import { and, eq, inArray, sql } from 'drizzle-orm';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { APICallError } from 'ai';

vi.mock('@/core/actions/webhook', async (actual) => {
  const { webhook } = await actual<typeof import('@/core/actions/webhook')>();

  return { webhook: { ...webhook, handle: vi.fn() } };
});
vi.mock('@/core/actions/http', async (actual) => {
  const { http } = await actual<typeof import('@/core/actions/http')>();

  return { http: { ...http, handle: vi.fn() } };
});

vi.mock('@/core/ai/openai/api', async (actual) => {
  const { openaiApi } = await actual<typeof import('@/core/ai/openai/api')>();
  return { openaiApi: { capacity: openaiApi.capacity, object: vi.fn() } };
});

vi.mock('@/core/ai/typesafe/api', async (actual) => {
  const original = await actual<typeof import('@/core/ai/typesafe/api')>();
  return {
    ...original,
    typesafeApi: {
      capacity: original.typesafeApi.capacity,
      query: vi.fn()
    }
  };
});

vi.mock('@/core/realtime', () => ({ publish: vi.fn() }));

vi.mock('@/core/records/cells', async (actual) => {
  const original = await actual<typeof import('@/core/records/cells')>();
  return {
    ...original,
    cells: {
      ...original.cells,
      queue: vi.fn(original.cells.queue),
      reserve: vi.fn(original.cells.reserve),
      count: vi.fn(original.cells.count),
      entries: vi.fn(original.cells.entries),
      cache: vi.fn(original.cells.cache),
      cascade: vi.fn(original.cells.cascade)
    }
  };
});

vi.mock('@/core/fields/runners', async (actual) => {
  const original = await actual<typeof import('@/core/fields/runners')>();
  return { ...original, execute: vi.fn(original.execute) };
});

vi.mock('./cells', async (actual) => {
  const original = await actual<typeof import('./cells')>();
  return { ...original, runRequest: vi.fn(original.runRequest) };
});

import { open, type Connection } from '@/core/database';
import { cell as cellTable } from '@/shared/entities/cell';
import { context as contextTable } from '@/shared/entities/context';
import {
  field as fieldTable,
  type default as Field
} from '@/shared/entities/field';
import { item as itemTable } from '@/shared/entities/item';
import { route as routeTable } from '@/shared/entities/route';
import { table as tableEntity } from '@/shared/entities/table';
import { view as viewTable } from '@/shared/entities/view';
import { workspace as workspaceTable } from '@/shared/entities/workspace';
import { http } from '@/core/actions/http';
import { webhook } from '@/core/actions/webhook';
import { openaiApi } from '@/core/ai/openai/api';
import { typesafeApi } from '@/core/ai/typesafe/api';
import { TooManyRequests } from '@/core/errors';
import { execute } from '@/core/fields/runners';
import { publish } from '@/core/realtime';
import { cells } from '@/core/records/cells';
import { jobs } from '@/core/records/jobs';
import { rows } from '@/core/records/rows';
import jobsService from '@/core/services/jobs';
import runs from '@/core/services/runs';
import { id } from '@/shared/testing/id';

import { attemptsMax, runRequest } from './cells';
import { dispatch } from './dispatch';
import { engine } from '.';

/** Against a real driver, since the queue a run drains is the database itself. */
let db: Connection;

let name: Field;
let headline: Field;

const scope = { workspace: 'w1' };

const query = vi.mocked(openaiApi.object);
const decide = vi.mocked(typesafeApi.query);

const requests = () =>
  vi.mocked(runRequest).mock.calls.map(([, request]) => request);

const run = async (table: string) => {
  const offset = {
    requests: requests().length,
    calls: vi.mocked(execute).mock.calls.length
  };

  engine.schedule(db, [table]);
  await engine.settle();

  return {
    cells: requests()
      .slice(offset.requests)
      .filter(({ attempt }) => attempt === 1)
      .reduce((sum, request) => sum + request.cells.length, 0),
    queried: vi
      .mocked(execute)
      .mock.calls.slice(offset.calls)
      .reduce((sum, [, rendered]) => sum + rendered.length, 0)
  };
};

const createTable = (title: string) => {
  const entity = db
    .insert(tableEntity)
    .values({ name: title, workspaceId: 'w1' })
    .returning()
    .get();

  rows.sync(db, entity.id);

  return entity;
};

/** A column, in its table's SQL. */
const save = (data: typeof fieldTable.$inferInsert) => {
  const entity = db.insert(fieldTable).values(data).returning().get();

  rows.sync(db, entity.tableId);

  return entity;
};

/** A table of people, each with the headline given, in its Name and Headline columns. */
const leads = (headlines: Record<string, string>) => {
  const entity = createTable('Leads');
  const items: Record<string, string> = {};

  // Left of every column a test adds, from position 0.
  [name, headline] = db
    .insert(fieldTable)
    .values(
      ['Name', 'Headline'].map((title, index) => ({
        name: title,
        type: 'static' as const,
        control: 'text' as const,
        position: index - 2,
        workspaceId: 'w1',
        tableId: entity.id
      }))
    )
    .returning()
    .all();
  rows.sync(db, entity.id);

  for (const tag of Object.keys(headlines))
    items[tag] = db
      .insert(itemTable)
      .values({ workspaceId: 'w1' })
      .returning()
      .get().id;

  rows.add(db, 'w1', entity.id, Object.values(items));

  for (const [tag, text] of Object.entries(headlines)) {
    cells.write(db, name, [{ item: items[tag], value: tag }]);
    cells.write(db, headline, [{ item: items[tag], value: text }]);
  }

  return { table: entity.id, items, headline };
};

const field = (tableId: string, prompt: string, position = 0) =>
  save({
    name: 'Fit',
    type: 'research',
    control: 'text',
    runnable: true,
    metadata: { prompt },
    position,
    workspaceId: 'w1',
    tableId
  });

/** A field's cells, by item: their state and value. */
const read = (target: Field) => {
  const values = new Map(
    rows.values(db, target).map(({ item, value }) => [item, value])
  );

  return Object.fromEntries(
    db
      .select()
      .from(cellTable)
      .where(eq(cellTable.fieldId, target.id))
      .all()
      .map(({ itemId, state, error }) => [
        itemId,
        error ? { state, error } : { state, value: values.get(itemId) ?? null }
      ])
  );
};

const createRoute = (origin: string, destination: string) => {
  const entity = db
    .insert(viewTable)
    .values({
      name: 'Push',
      tableId: origin,
      workspaceId: 'w1',
      filterAt: new Date(0)
    })
    .returning()
    .get();

  db.insert(routeTable)
    .values({
      viewId: entity.id,
      destinationId: destination,
      createdAt: new Date(0)
    })
    .run();
};

const listItems = (tableId: string) =>
  db
    .all<{ item: string }>(
      sql.raw(`SELECT "item" FROM "${tableId}" ORDER BY "item"`)
    )
    .map(({ item }) => item);

const people = (count: number, offset = 0) =>
  Object.fromEntries(
    Array.from({ length: count }, (_, i) => [
      `p${i + offset}`,
      `h${i + offset}`
    ])
  );

/** The question a prompt asks, before the row it is sent with. */
const question = (prompt: string) =>
  prompt.split('\n\n')[0].replace('QUESTION:\n', '');

/** Responds to each prompt with its question, upper-cased. */
const echo = async (
  _db: unknown,
  _system: string,
  _schema: unknown,
  prompt: string
) => ({
  value: question(prompt).toUpperCase(),
  reasoning: 'Read it'
});

beforeEach(() => {
  vi.resetAllMocks();

  db = open(':memory:');

  db.insert(workspaceTable).values({ id: 'w1', name: 'RowSurf' }).run();

  query.mockImplementation(echo as any);
});

afterEach(() => {
  engine.stop();
  db.$client.close();
});

describe('fields', () => {
  it('fills in each queued row from its prompt, querying the model once a row, a request each', async () => {
    const { table, items } = await leads({ ada: 'CTO', bob: 'Chef' });
    const fit = await field(table, `Is {{field:${headline.id}}} technical?`);

    await cells.queue(db, table, [fit.id]);

    expect(await run(table)).toEqual({ cells: 2, queried: 2 });
    expect(await read(fit)).toEqual({
      [items.ada]: { state: 'done', value: 'IS CTO TECHNICAL?' },
      [items.bob]: { state: 'done', value: 'IS CHEF TECHNICAL?' }
    });
    expect(requests().map((request) => request.cells.length)).toEqual([1, 1]);
  });

  it('runs a column only on the rows its condition holds for, and what its settings read only on those, skipping the rest', async () => {
    const { table, items } = await leads({ ada: 'CTO', bob: 'Chef' });
    const role = await field(table, `What is {{field:${headline.id}}}?`);
    const fit = await field(table, `Is {{field:${role.id}}} technical?`, 1);

    db.update(fieldTable)
      .set({ condition: { code: `{{field:${headline.id}}} === 'CTO'` } })
      .where(eq(fieldTable.id, fit.id))
      .run();
    await cells.queue(db, table, [fit.id]);

    expect(await run(table)).toEqual({ cells: 2, queried: 2 });
    expect(await read(role)).toEqual({
      [items.ada]: { state: 'done', value: 'WHAT IS CTO?' }
    });
    expect(await read(fit)).toEqual({
      [items.ada]: { state: 'done', value: 'IS WHAT IS CTO? TECHNICAL?' },
      [items.bob]: { state: 'skipped', value: null }
    });
    expect(query).toHaveBeenCalledTimes(2);
    expect(cells.open(db, table, Object.values(items))).toEqual([]);
  });

  it('runs what a condition reads before checking it', async () => {
    const { table, items } = await leads({ ada: 'CTO', bob: 'Chef' });
    const role = await field(table, `What is {{field:${headline.id}}}?`);
    const fit = await field(table, `Is {{field:${headline.id}}} technical?`, 1);

    db.update(fieldTable)
      .set({ condition: { code: `{{field:${headline.id}}} === 'CTO'` } })
      .where(eq(fieldTable.id, role.id))
      .run();
    db.update(fieldTable)
      .set({ condition: { code: `{{field:${role.id}}} == null` } })
      .where(eq(fieldTable.id, fit.id))
      .run();
    await cells.queue(db, table, [fit.id]);
    await run(table);

    expect(await read(fit)).toEqual({
      [items.ada]: { state: 'skipped', value: null },
      [items.bob]: { state: 'done', value: 'IS CHEF TECHNICAL?' }
    });
  });

  it('clears what a cell held when its condition skips it, making what reads it stale', async () => {
    const { table, items } = await leads({ bob: 'Chef' });
    const role = await field(table, `What is {{field:${headline.id}}}?`);
    const fit = await field(table, `Is {{field:${role.id}}} technical?`, 1);

    await cells.queue(db, table, [role.id, fit.id]);
    await run(table);
    db.update(fieldTable)
      .set({ condition: { code: `{{field:${headline.id}}} === 'CTO'` } })
      .where(eq(fieldTable.id, role.id))
      .run();
    await cells.queue(db, table, [role.id], { force: true });

    expect(await run(table)).toEqual({ cells: 0, queried: 0 });
    expect(await read(role)).toEqual({
      [items.bob]: { state: 'skipped', value: null }
    });
    expect(await read(fit)).toEqual({
      [items.bob]: { state: 'stale', value: 'IS WHAT IS CHEF? TECHNICAL?' }
    });
  });

  it('errors a row whose condition gives a function, rather than running it', async () => {
    const { table, items } = await leads({ ada: 'CTO' });
    const fit = await field(table, `Is {{field:${headline.id}}} technical?`);

    db.update(fieldTable)
      .set({ condition: { code: `{{field:${headline.id}}}?.trim` } })
      .where(eq(fieldTable.id, fit.id))
      .run();
    await cells.queue(db, table, [fit.id]);

    expect(await run(table)).toEqual({ cells: 0, queried: 0 });
    expect(await read(fit)).toEqual({
      [items.ada]: {
        state: 'error',
        error:
          'Condition failed: TypeError: expected a value, received a function'
      }
    });
  });

  it('runs a row its condition passes when what its settings read cannot be queued for it', async () => {
    const { table, items } = await leads({ ada: 'CTO' });
    const role = await field(table, `What is {{field:${headline.id}}}?`);
    const fit = await field(table, `Is {{field:${role.id}}} technical?`, 1);

    db.update(fieldTable)
      .set({ condition: { code: `{{field:${headline.id}}} !== 'Chef'` } })
      .where(eq(fieldTable.id, fit.id))
      .run();
    await cells.queue(db, table, [fit.id]);
    vi.mocked(cells.queue).mockReturnValue([]);

    expect(await run(table)).toEqual({ cells: 1, queried: 1 });
    expect(await read(role)).toEqual({});
    expect(await read(fit)).toMatchObject({ [items.ada]: { state: 'done' } });
  });

  it('runs what a passing row reads once more where it failed before the run, and no more', async () => {
    const { table, items } = await leads({ ada: 'CTO' });
    const role = await field(table, `What is {{field:${headline.id}}}?`);
    const fit = await field(table, `Is {{field:${role.id}}} technical?`, 1);

    query.mockImplementation((async (
      _db: unknown,
      _: string,
      __: unknown,
      prompt: string
    ) => {
      if (question(prompt).startsWith('What is')) throw new Error('Down');
      return echo(_db, _, __, prompt);
    }) as any);

    db.update(fieldTable)
      .set({ condition: { code: `{{field:${headline.id}}} === 'CTO'` } })
      .where(eq(fieldTable.id, fit.id))
      .run();
    await cells.queue(db, table, [role.id]);
    await run(table);
    db.update(cellTable)
      .set({ updatedAt: new Date(0) })
      .where(eq(cellTable.fieldId, role.id))
      .run();
    await cells.queue(db, table, [fit.id]);
    await run(table);

    expect(
      query.mock.calls.filter(([, , , prompt]) =>
        question(prompt).startsWith('What is')
      )
    ).toHaveLength(2);
    expect(await read(role)).toEqual({
      [items.ada]: { state: 'error', error: 'Something went wrong' }
    });
    expect(await read(fit)).toEqual({
      [items.ada]: { state: 'done', value: 'IS  TECHNICAL?' }
    });
  });

  it('works out a formula from what it reads, never from the cache, as its column holds it, erroring a row it throws on, runs too long on or gives what the column cannot hold', async () => {
    const { table, items } = await leads({
      ada: 'CTO',
      bob: 'Chef',
      cy: 'Founder'
    });
    const formula = (
      title: string,
      control: Field['control'],
      code: string,
      position: number
    ) =>
      save({
        name: title,
        type: 'formula',
        control,
        runnable: true,
        metadata: { script: { code }, options: ['Exec', 'Staff'] },
        position,
        workspaceId: 'w1',
        tableId: table
      });
    const text = `{{field:${headline.id}}}`;
    const fieldSelect = await formula(
      'Band',
      'select',
      `${text} === 'CTO' ? 'Exec' : ${text} === 'Chef' ? 'Staff' : ${text}`,
      0
    );
    const fieldThrow = await formula(
      'Size',
      'number',
      `${text} === 'Chef' ? ${text}.missing.length : ${text}.length`,
      1
    );
    const fieldFunction = await formula('Shout', 'text', `${text}?.trim`, 2);
    const fieldTimeout = await formula(
      'Slow',
      'number',
      `${text} === 'Chef' ? 'a'.repeat(3e6).lastIndexOf('a'.repeat(1e5) + 'b') : 1`,
      3
    );
    const fieldObject = await formula(
      'Mask',
      'text',
      `({ toJSON: () => undefined, at: ${text} })`,
      4
    );

    db.update(fieldTable)
      .set({ condition: { code: `${text} !== 'Founder'` } })
      .where(eq(fieldTable.id, fieldThrow.id))
      .run();
    await cells.queue(db, table, [
      fieldSelect.id,
      fieldThrow.id,
      fieldFunction.id,
      fieldTimeout.id,
      fieldObject.id
    ]);
    await run(table);

    expect(await read(fieldSelect)).toEqual({
      [items.ada]: { state: 'done', value: 'Exec' },
      [items.bob]: { state: 'done', value: 'Staff' },
      [items.cy]: {
        state: 'error',
        error: expect.stringMatching(/^Formula failed: /)
      }
    });
    expect(await read(fieldThrow)).toEqual({
      [items.ada]: { state: 'done', value: 3 },
      [items.bob]: {
        state: 'error',
        error: expect.stringMatching(/^Formula failed: TypeError/)
      },
      [items.cy]: { state: 'skipped', value: null }
    });
    expect(Object.values(await read(fieldFunction))).toEqual(
      Array(3).fill({
        state: 'error',
        error:
          'Formula failed: TypeError: expected a value, received a function'
      })
    );
    expect(await read(fieldTimeout)).toEqual({
      [items.ada]: { state: 'done', value: 1 },
      [items.bob]: {
        state: 'error',
        error: 'Formula failed: InternalError: interrupted'
      },
      [items.cy]: { state: 'done', value: 1 }
    });
    expect(Object.values(await read(fieldObject))).toEqual(
      Array(3).fill({
        state: 'error',
        error:
          'Formula failed: TypeError: expected a value, received one with no JSON form'
      })
    );

    await cells.queue(db, table, [fieldSelect.id], { force: true });

    expect(await run(table)).toEqual({ cells: 3, queried: 3 });
  });

  it("hands each request the table's group, and moves the table's job on as its columns run, closing it once the table settles", async () => {
    const { table } = await leads({ ada: 'CTO' });
    const fit = await field(table, `Is {{field:${headline.id}}} technical?`);
    const { job } = await jobs.ensure(db, scope, {
      name: 'Running columns',
      type: 'fields',
      group: `fields-${table}`
    });

    await cells.queue(db, table, [fit.id]);
    await run(table);

    expect(requests()).toEqual([
      expect.objectContaining({
        field: fit.id,
        table,
        group: `fields-${table}`,
        attempt: 1
      })
    ]);
    expect(
      vi.mocked(publish).mock.calls.filter(([, topic]) => topic === 'job')
    ).toEqual([
      ['w1', 'job'],
      ['w1', 'job'],
      ['w1', 'job']
    ]);
    expect(jobsService.get(db, job.id, scope).status).toBe('success');
  });

  it('ends a cell whose request failed for good as an error, and reads it no more', async () => {
    const { table, items } = await leads({ ada: 'CTO' });
    const fit = await field(table, `Is {{field:${headline.id}}} technical?`);

    vi.mocked(cells.cache).mockImplementationOnce(() => {
      throw new Error('Down');
    });

    await cells.queue(db, table, [fit.id]);

    expect(await run(table)).toEqual({ cells: 1, queried: 0 });
    expect(requests()).toHaveLength(1);
    expect(await read(fit)).toEqual({
      [items.ada]: { state: 'error', error: 'Something went wrong' }
    });
    expect(vi.mocked(publish)).toHaveBeenLastCalledWith('w1', 'cell', {
      cells: [
        expect.objectContaining({
          state: 'error',
          error: 'Something went wrong'
        })
      ]
    });
  });

  it('runs each cell once, though another dispatch reads the table while it waits, or its request comes twice', async () => {
    const { table, items } = await leads({ ada: 'CTO', bob: 'Chef' });
    const fit = await field(table, `Is {{field:${headline.id}}} technical?`);
    const { signal } = new AbortController();

    await cells.queue(db, table, [fit.id]);

    const first = await dispatch(db, table);
    const second = await dispatch(db, table);

    for (const request of [
      ...first.requests,
      ...second.requests,
      ...first.requests
    ])
      await runRequest(db, request, signal);

    expect(first.requests).toHaveLength(2);
    expect(second.requests).toEqual([]);
    expect(query).toHaveBeenCalledTimes(2);
    expect(await read(fit)).toEqual({
      [items.ada]: { state: 'done', value: 'IS CTO TECHNICAL?' },
      [items.bob]: { state: 'done', value: 'IS CHEF TECHNICAL?' }
    });
  });

  it('leaves the cells another dispatch reserved first to the requests it sent', async () => {
    const { table } = await leads({ ada: 'CTO', bob: 'Chef' });
    const fit = await field(table, `{{field:${headline.id}}}`);

    await cells.queue(db, table, [fit.id]);

    const { cells: actualCells } = await vi.importActual<
      typeof import('@/core/records/cells')
    >('@/core/records/cells');
    vi.mocked(cells.reserve).mockImplementation((connection, ids) =>
      actualCells.reserve(connection, ids).slice(0, 1)
    );

    expect(await run(table)).toEqual({ cells: 1, queried: 1 });
    expect(
      Object.values(await read(fit))
        .map(({ state }) => state)
        .sort()
    ).toEqual(['done', 'reserved']);
  });

  it('reserves nothing when a dispatch fails before it does, so the next one does', async () => {
    const { table, items } = await leads({ ada: 'CTO', bob: 'Chef' });
    const fit = await field(table, `Is {{field:${headline.id}}} technical?`);

    await cells.queue(db, table, [fit.id]);
    vi.mocked(cells.count).mockImplementationOnce(() => {
      throw new Error('Down');
    });

    expect(await run(table)).toEqual({ cells: 0, queried: 0 });
    expect(
      db
        .select()
        .from(cellTable)
        .where(
          and(eq(cellTable.fieldId, fit.id), eq(cellTable.state, 'queued'))
        )
        .all()
    ).toHaveLength(2);

    expect(await run(table)).toEqual({ cells: 2, queried: 2 });
    expect(await read(fit)).toEqual({
      [items.ada]: { state: 'done', value: 'IS CTO TECHNICAL?' },
      [items.bob]: { state: 'done', value: 'IS CHEF TECHNICAL?' }
    });
  });

  it('gathers up to 25 rows of a formula into a request, rather than a request each', async () => {
    const { table } = await leads(people(30));
    const size = await save({
      name: 'Size',
      type: 'formula',
      control: 'number',
      runnable: true,
      metadata: { script: { code: `{{field:${headline.id}}}.length` } },
      position: 0,
      workspaceId: 'w1',
      tableId: table
    });

    await cells.queue(db, table, [size.id]);

    expect(await run(table)).toEqual({ cells: 30, queried: 30 });
    expect(requests().map((request) => request.cells.length)).toEqual([25, 5]);
    expect(Object.values(await read(size)).map(({ state }) => state)).toEqual(
      Array(30).fill('done')
    );
  });

  it("writes a failed request's error on each of its cells, and saves the other requests", async () => {
    const { table } = await leads(people(30));
    const size = await save({
      name: 'Size',
      type: 'formula',
      control: 'number',
      runnable: true,
      metadata: { script: { code: `{{field:${headline.id}}}.length` } },
      position: 0,
      workspaceId: 'w1',
      tableId: table
    });
    const { cells: actualCells } = await vi.importActual<
      typeof import('@/core/records/cells')
    >('@/core/records/cells');

    vi.mocked(cells.entries).mockImplementation((connection, ids) => {
      if (ids.length === 25) throw new Error('Down');
      return actualCells.entries(connection, ids);
    });
    await cells.queue(db, table, [size.id]);

    expect(await run(table)).toEqual({ cells: 30, queried: 5 });

    const entities = db
      .select()
      .from(cellTable)
      .where(eq(cellTable.fieldId, size.id))
      .all();

    expect(entities.filter(({ state }) => state === 'done')).toHaveLength(5);
    expect(
      entities.filter(
        ({ state, error }) =>
          state === 'error' && error === 'Something went wrong'
      )
    ).toHaveLength(25);
  });

  it('asks again once an entry of the AI context it reads changes, though it has an answer for the old one', async () => {
    const { table } = await leads({ ada: 'CTO' });
    const fit = await field(
      table,
      `Does {{field:${headline.id}}} sell to {{context:audience}}?`
    );
    const context = db
      .insert(contextTable)
      .values({
        metadata: { audience: { name: 'Audience', value: 'Sales leaders' } },
        workspaceId: 'w1'
      })
      .returning()
      .get();

    await cells.queue(db, table, [fit.id]);
    await run(table);

    await cells.queue(db, table, [fit.id], { force: true });
    expect(await run(table)).toEqual({ cells: 1, queried: 0 });

    db.update(contextTable)
      .set({
        metadata: { audience: { name: 'Audience', value: 'Engineers' } }
      })
      .where(eq(contextTable.id, context.id))
      .run();

    await cells.queue(db, table, [fit.id], { force: true });
    expect(await run(table)).toEqual({ cells: 1, queried: 1 });
    expect(query.mock.calls.map(([, , , prompt]) => question(prompt))).toEqual([
      'Does CTO sell to Sales leaders?',
      'Does CTO sell to Engineers?'
    ]);
  });

  it("passes an object column's properties on to the columns showing them, and names them to the columns reading it", async () => {
    const { table, items } = await leads({ ada: 'CTO', bob: 'Chef' });
    const funding = await save({
      name: 'Funding',
      type: 'research',
      control: 'object',
      runnable: true,
      metadata: {
        prompt: `Funding of {{field:${headline.id}}}`,
        properties: [
          { id: id(10), name: 'Round', control: 'text' },
          { id: id(11), name: 'Raised', control: 'number' }
        ]
      },
      position: 0,
      workspaceId: 'w1',
      tableId: table
    });
    const round = await save({
      name: 'Round',
      type: 'property',
      control: 'text',
      runnable: false,
      metadata: { field: funding.id, property: id(10) },
      position: 1,
      workspaceId: 'w1',
      tableId: table
    });
    const summary = await field(table, `Sum up {{field:${funding.id}}}`, 2);
    const respond =
      (value: (text: string) => string | null) =>
      async (
        _db: unknown,
        _: string,
        schema: { parse: (response: unknown) => unknown },
        prompt: string
      ) => {
        const text = question(prompt);

        return schema.parse({
          value: text.startsWith('Sum up')
            ? text
            : { Round: value(text), Raised: 5 },
          reasoning: 'Read it'
        });
      };

    query.mockImplementation(
      respond((text) => (text.includes('CTO') ? text : null)) as any
    );

    await cells.queue(db, table, [funding.id, summary.id]);
    await run(table);

    expect(await read(funding)).toEqual({
      [items.ada]: {
        state: 'done',
        value: { [id(10)]: 'Funding of CTO', [id(11)]: 5 }
      },
      [items.bob]: { state: 'done', value: { [id(10)]: null, [id(11)]: 5 } }
    });
    expect(await read(round)).toEqual({
      [items.ada]: { state: 'done', value: 'Funding of CTO' }
    });
    expect(await read(summary)).toEqual({
      [items.ada]: {
        state: 'done',
        value: 'Sum up Round: Funding of CTO; Raised: 5'
      },
      [items.bob]: { state: 'done', value: 'Sum up Raised: 5' }
    });
    expect(publish).toHaveBeenCalledWith('w1', 'cell', {
      cells: expect.arrayContaining([
        {
          item: items.ada,
          field: round.id,
          state: 'done',
          value: 'Funding of CTO',
          error: null
        }
      ])
    });

    db.update(fieldTable)
      .set({
        metadata: {
          ...funding.metadata,
          prompt: `Rounds of {{field:${headline.id}}}`
        }
      })
      .where(eq(fieldTable.id, funding.id))
      .run();
    query.mockImplementation(respond((text) => text) as any);

    await cells.queue(db, table, [funding.id], { force: true });
    await run(table);

    expect(await read(round)).toEqual({
      [items.ada]: { state: 'done', value: 'Rounds of CTO' },
      [items.bob]: { state: 'done', value: 'Rounds of Chef' }
    });
    expect(await read(summary)).toEqual({
      [items.ada]: {
        state: 'stale',
        value: 'Sum up Round: Funding of CTO; Raised: 5'
      },
      [items.bob]: { state: 'stale', value: 'Sum up Raised: 5' }
    });
  });

  it('reads nothing of a column whose cells in flight already fill its backlog', async () => {
    const { table } = await leads({ ada: 'CTO', bob: 'Chef' });
    const fit = await field(table, `{{field:${headline.id}}}`);

    await cells.queue(db, table, [fit.id]);
    vi.mocked(cells.count).mockReturnValueOnce(
      openaiApi.capacity.concurrent * 10 + 5
    );

    expect((await dispatch(db, table)).requests).toEqual([]);
    expect(
      db
        .select()
        .from(cellTable)
        .where(
          and(eq(cellTable.fieldId, fit.id), eq(cellTable.state, 'queued'))
        )
        .all()
    ).toHaveLength(2);
  });

  it('runs again only the cells a rate limit held back', async () => {
    const { table, items } = await leads({ ada: 'CTO', bob: 'Chef' });
    const fit = await field(table, `{{field:${headline.id}}}`);
    let limited = false;

    query.mockImplementation((async (
      _db: unknown,
      _: string,
      __: unknown,
      prompt: string
    ) => {
      if (question(prompt) === 'Chef' && !limited) {
        limited = true;
        throw new APICallError({
          message: 'overloaded',
          url: 'https://api.test',
          requestBodyValues: {},
          statusCode: 429,
          isRetryable: true
        });
      }
      return echo(_db, _, __, prompt);
    }) as any);

    await cells.queue(db, table, [fit.id]);
    await run(table);

    expect(await read(fit)).toEqual({
      [items.ada]: { state: 'done', value: 'CTO' },
      [items.bob]: { state: 'done', value: 'CHEF' }
    });
    expect(query).toHaveBeenCalledTimes(3);
    expect(requests().map(({ attempt }) => attempt)).toEqual([1, 1, 2]);
  });

  it("runs no more of a provider's requests at once than it takes, sharing them across tables", async () => {
    const first = await leads(people(30));
    const second = await leads(people(30, 30));
    const { promise, resolve } = Promise.withResolvers<void>();
    let count = 0;
    let peak = 0;

    query.mockImplementation((async (
      _db: unknown,
      _: string,
      __: unknown,
      prompt: string
    ) => {
      peak = Math.max(peak, ++count);
      await promise;
      count--;
      return echo(_db, _, __, prompt);
    }) as any);

    for (const { table, headline: column } of [first, second])
      await cells.queue(db, table, [
        (await field(table, `{{field:${column.id}}}`)).id
      ]);

    engine.schedule(db, [first.table, second.table]);

    const work = engine.settle();

    await vi.waitFor(() => expect(count).toBe(openaiApi.capacity.concurrent));
    resolve();
    await work;

    expect(peak).toBe(openaiApi.capacity.concurrent);
    expect(query).toHaveBeenCalledTimes(60);
  });

  it('sends the row with a prompt that names nothing of it', async () => {
    const { table } = await leads({ ada: 'CTO' });
    const fit = await field(table, 'Is this person technical?');

    await cells.queue(db, table, [fit.id]);
    await run(table);

    expect(query.mock.calls[0][3]).toBe(
      'QUESTION:\nIs this person technical?\n\nROW:\nName: ada\nHeadline: CTO'
    );
    expect(Object.keys(query.mock.calls[0][4]?.tools ?? {})).toEqual([
      'web_search'
    ]);
  });

  it('errors a research cell whose searches all failed, rather than keep what it answered without them', async () => {
    const { table, items } = await leads({ ada: 'CTO' });
    const fit = await field(table, 'Is this person technical?');

    query.mockImplementationOnce((async (
      _db: unknown,
      _: string,
      __: unknown,
      ___: string,
      { onStepFinish }: { onStepFinish: (step: unknown) => void }
    ) => {
      onStepFinish({
        content: [
          {
            type: 'tool-error',
            toolName: 'web_search',
            input: { query: 'ada' },
            error: new Error('Down')
          }
        ]
      });
      return { value: 'Yes', reasoning: 'Guessed' };
    }) as any);

    await cells.queue(db, table, [fit.id]);
    await run(table);

    expect(await read(fit)).toEqual({
      [items.ada]: { state: 'error', error: 'Web search failed' }
    });
  });

  it('keeps the searches a research cell made in its metadata, failed ones with why', async () => {
    const { table, items } = await leads({ ada: 'CTO' });
    const fit = await field(table, 'Is this person technical?');

    query.mockImplementationOnce((async (
      _db: unknown,
      _: string,
      __: unknown,
      ___: string,
      { onStepFinish }: { onStepFinish: (step: unknown) => void }
    ) => {
      onStepFinish({
        content: [
          {
            type: 'tool-result',
            toolName: 'web_search',
            output: { action: { type: 'search', query: 'ada' } }
          },
          {
            type: 'tool-error',
            toolName: 'web_search',
            error: new Error('Blocked')
          }
        ]
      });
      onStepFinish({
        content: [
          {
            type: 'tool-result',
            toolName: 'web_search',
            output: { action: { type: 'openPage', url: 'https://acme.com' } }
          }
        ]
      });
      return { value: 'Yes', reasoning: 'Found it' };
    }) as any);

    await cells.queue(db, table, [fit.id]);
    await run(table);

    const [cell] = await cells.get(db, [fit.id], [items.ada]);

    expect(cell.metadata).toEqual({
      reasoning: 'Found it',
      steps: [
        { tool: 'web_search', input: { query: 'ada' } },
        { tool: 'web_search', input: {}, error: 'Error: Blocked' },
        { tool: 'web_search', input: { url: 'https://acme.com' } }
      ]
    });
  });

  it('sends the row with the columns to its left, and none to its right', async () => {
    const { table } = await leads({ ada: 'CTO' });
    const role = await field(table, `What is {{field:${headline.id}}}?`, 0);
    const fit = await field(table, 'Is this person technical?', 1);

    db.update(fieldTable)
      .set({ name: 'Role' })
      .where(eq(fieldTable.id, role.id))
      .run();
    await cells.queue(db, table, [role.id, fit.id]);
    await run(table);

    expect(query.mock.calls.map(([, , , prompt]) => prompt)).toEqual([
      'QUESTION:\nWhat is CTO?\n\nROW:\nName: ada\nHeadline: CTO',
      'QUESTION:\nIs this person technical?\n\nROW:\nName: ada\nHeadline: CTO\nRole: WHAT IS CTO?'
    ]);
  });

  it('queries nothing again for inputs it has a response to, here or on another table', async () => {
    const { table } = await leads({ ada: 'CTO' });
    const fit = await field(table, 'Is this person technical?');

    await cells.queue(db, table, [fit.id]);
    await run(table);

    await cells.queue(db, table, [fit.id], { force: true });
    expect(await run(table)).toEqual({ cells: 1, queried: 0 });

    const copy = await leads({ ada: 'CTO' });
    const column = await field(copy.table, 'Is this person technical?');

    await cells.queue(db, copy.table, [column.id]);
    expect(await run(copy.table)).toEqual({ cells: 1, queried: 0 });
    expect(query).toHaveBeenCalledTimes(1);
  });

  it('marks what reads a value stale when it changes, and leaves it done when it holds', async () => {
    const { table, items } = await leads({ ada: 'cto' });
    const title = await field(table, `Title of {{field:${headline.id}}}`);
    const fit = await field(table, `Fit: {{field:${title.id}}}`, 1);

    await cells.queue(db, table, [title.id, fit.id]);
    await run(table);

    cells.write(db, headline, [
      { item: items.ada, value: 'Chief technology officer' }
    ]);

    query.mockResolvedValueOnce({ value: 'TITLE OF CTO', reasoning: 'Same' });
    await cells.queue(db, table, [title.id], { force: true });
    await run(table);

    expect(await read(fit)).toEqual({
      [items.ada]: { state: 'done', value: 'FIT: TITLE OF CTO' }
    });

    query.mockResolvedValueOnce({ value: 'CTO', reasoning: 'Shorter' });
    cells.write(db, headline, [{ item: items.ada, value: 'CTO at Acme' }]);
    await cells.queue(db, table, [title.id], { force: true });
    await run(table);

    expect(await read(title)).toEqual({
      [items.ada]: { state: 'done', value: 'CTO' }
    });
    expect(await read(fit)).toEqual({
      [items.ada]: { state: 'stale', value: 'FIT: TITLE OF CTO' }
    });
  });

  it('tells the workspace a cell is running, what it came to, and what went stale', async () => {
    const { table, items } = await leads({ ada: 'cto' });
    const title = await field(table, `Title of {{field:${headline.id}}}`);
    const fit = await field(table, `Fit: {{field:${title.id}}}`, 1);

    await cells.queue(db, table, [title.id, fit.id]);
    await run(table);

    const cell = (column: string) => ({ item: items.ada, field: column });

    cells.write(db, headline, [{ item: items.ada, value: 'CTO at Acme' }]);
    query.mockResolvedValueOnce({ value: 'CTO', reasoning: 'Shorter' });
    await cells.queue(db, table, [title.id], { force: true });
    vi.mocked(publish).mockClear();
    await run(table);

    expect(vi.mocked(publish).mock.calls).toEqual([
      ['w1', 'cell', { cells: [{ ...cell(title.id), state: 'running' }] }],
      [
        'w1',
        'cell',
        {
          cells: [
            {
              ...cell(title.id),
              state: 'done',
              value: 'CTO',
              metadata: { reasoning: 'Shorter' },
              error: null
            },
            { ...cell(fit.id), state: 'stale' }
          ]
        }
      ]
    ]);

    await cells.queue(db, table, [title.id], { force: true });
    vi.mocked(publish).mockClear();
    await run(table);

    expect(vi.mocked(publish).mock.calls).toEqual([
      [
        'w1',
        'cell',
        {
          cells: [
            {
              ...cell(title.id),
              state: 'done',
              value: 'CTO',
              metadata: { reasoning: 'Shorter' },
              error: null
            }
          ]
        }
      ]
    ]);
  });

  it("writes a row's failure on its cell, saying nothing of the provider, and goes on with the rest", async () => {
    const { table, items } = await leads({ ada: 'CTO', bob: 'Chef' });
    const fit = await field(table, `{{field:${headline.id}}}`);

    query.mockImplementation((async (
      _db: unknown,
      _: string,
      __: unknown,
      prompt: string
    ) => {
      if (question(prompt) === 'Chef') throw new Error('Refused');
      return echo(_db, _, __, prompt);
    }) as any);

    await cells.queue(db, table, [fit.id]);

    expect(await run(table)).toEqual({ cells: 2, queried: 2 });
    expect(await read(fit)).toEqual({
      [items.ada]: { state: 'done', value: 'CTO' },
      [items.bob]: { state: 'error', error: 'Something went wrong' }
    });
    expect(requests()).toHaveLength(2);
  });

  it('saves no value whose change it could not pass on to what reads it', async () => {
    const { table, items } = await leads({ ada: 'cto' });
    const title = await field(table, `Title of {{field:${headline.id}}}`);
    const fit = await field(table, `Fit: {{field:${title.id}}}`, 1);

    await cells.queue(db, table, [title.id, fit.id]);
    await run(table);

    vi.mocked(cells.cascade).mockImplementationOnce(() => {
      throw new Error('Down');
    });
    query.mockResolvedValueOnce({ value: 'CTO', reasoning: 'Shorter' });
    cells.write(db, headline, [{ item: items.ada, value: 'CTO at Acme' }]);
    await cells.queue(db, table, [title.id], { force: true });
    await run(table);

    expect(await read(title)).toEqual({
      [items.ada]: { state: 'error', error: 'Something went wrong' }
    });
    expect(await read(fit)).toEqual({
      [items.ada]: { state: 'done', value: 'FIT: TITLE OF CTO' }
    });
  });

  it('writes the error on the cells of a column it cannot render, and goes on with the next', async () => {
    const { table, items } = await leads({ ada: 'CTO' });
    const column = await field(table, '');
    const fit = await field(table, `{{field:${headline.id}}}`, 1);

    await cells.queue(db, table, [column.id, fit.id]);

    expect(await run(table)).toEqual({ cells: 2, queried: 1 });
    expect(await read(column)).toEqual({
      [items.ada]: { state: 'error', error: 'A column needs a prompt' }
    });
    expect(await read(fit)).toEqual({
      [items.ada]: { state: 'done', value: 'CTO' }
    });
  });

  it('sends a row down its routes as soon as its own cells settle, while the rest still run', async () => {
    const { table, items } = await leads({ ada: 'CTO', bob: 'Chef' });
    const fit = await field(table, `{{field:${headline.id}}}`);
    const destination = createTable('Hot');
    let snapshot: string[] = [];

    await createRoute(table, destination.id);
    query.mockImplementation((async (
      _db: unknown,
      _: string,
      __: unknown,
      prompt: string
    ) => {
      if (question(prompt) === 'Chef')
        snapshot = await vi.waitFor(async () => {
          const ids = await listItems(destination.id);

          expect(ids).toHaveLength(1);
          return ids;
        });
      return echo(_db, _, __, prompt);
    }) as any);

    await cells.queue(db, table, [fit.id]);
    await run(table);

    expect(snapshot).toEqual([items.ada]);
    expect(await listItems(destination.id)).toEqual(
      [items.ada, items.bob].sort()
    );
    expect(await read(fit)).toEqual({
      [items.ada]: { state: 'done', value: 'CTO' },
      [items.bob]: { state: 'done', value: 'CHEF' }
    });
  });

  it('runs nothing more of a table whose job is cancelled, dropping the requests waiting their turn and saving nothing of those running', async () => {
    const { table } = await leads(people(7));
    const action = await save({
      name: 'Webhook',
      type: 'action_webhook',
      control: 'boolean',
      runnable: true,
      metadata: {
        endpoint: 'https://example.com/hook',
        content: [{ key: 'name', value: `{{field:${name.id}}}` }]
      },
      position: 0,
      workspaceId: 'w1',
      tableId: table
    });
    const { promise, resolve } = Promise.withResolvers<void>();

    vi.mocked(webhook.handle).mockImplementation(async () => {
      await promise;
      return { value: true };
    });

    const { job } = runs.create(db, scope, { id: table, fields: [action.id] });
    const work = engine.settle();

    await vi.waitFor(() =>
      expect(webhook.handle).toHaveBeenCalledTimes(webhook.capacity.concurrent)
    );
    await jobsService.cancel(db, [`fields-${table}`]);
    resolve();
    await work;

    expect(webhook.handle).toHaveBeenCalledTimes(webhook.capacity.concurrent);
    expect(await read(action)).toEqual({});
    expect(jobsService.get(db, job.id, scope).status).toBe('cancelled');
  });

  it('puts back what it was running when the app stopped, and runs every table with cells to run or a job open once it starts', async () => {
    const { table, items } = await leads({
      ada: 'CTO',
      bob: 'Chef',
      cy: 'Founder'
    });
    const fit = await field(table, `Is {{field:${headline.id}}} technical?`);
    const second = await leads({ dan: 'CFO' });
    const { job } = await jobs.ensure(db, scope, {
      name: 'Running columns',
      type: 'fields',
      group: `fields-${second.table}`
    });

    await cells.queue(db, table, [fit.id]);

    const entities = await cells.batch(db, table, fit.id, 2);

    await cells.reserve(
      db,
      entities.map((entity) => entity.id)
    );
    await cells.start(db, [entities[1].id]);
    await engine.settle();

    expect(requests()).toEqual([]);

    await engine.start(db);
    await engine.settle();

    expect(await read(fit)).toEqual({
      [items.ada]: { state: 'done', value: 'IS CTO TECHNICAL?' },
      [items.bob]: { state: 'done', value: 'IS CHEF TECHNICAL?' },
      [items.cy]: { state: 'done', value: 'IS FOUNDER TECHNICAL?' }
    });
    expect(jobsService.get(db, job.id, scope).status).toBe('success');
  });

  it('runs a decision column for each control, scaling scores to 0–100 and keeping confidence', async () => {
    const { table, items } = await leads({ ada: 'CTO' });

    const [buyer, tier, score] = db
      .insert(fieldTable)
      .values([
        {
          name: 'Buyer',
          type: 'decision',
          control: 'boolean',
          runnable: true,
          metadata: { prompt: `Does {{field:${headline.id}}} buy?` },
          position: 0,
          workspaceId: 'w1',
          tableId: table
        },
        {
          name: 'Tier',
          type: 'decision',
          control: 'select',
          runnable: true,
          metadata: { prompt: 'Which tier?', options: ['A', 'B'] },
          position: 1,
          workspaceId: 'w1',
          tableId: table
        },
        {
          name: 'Score',
          type: 'decision',
          control: 'number',
          runnable: true,
          metadata: { prompt: 'How well?' },
          position: 2,
          workspaceId: 'w1',
          tableId: table
        }
      ])
      .returning()
      .all();
    rows.sync(db, table);

    decide
      .mockResolvedValueOnce({ result: { type: 'noul', noul: 0.8 } } as never)
      .mockResolvedValueOnce({
        result: {
          type: 'choice',
          choice: 'A',
          confidence: 0.9,
          probabilities: { A: 0.9, B: 0.1 }
        }
      } as never)
      .mockResolvedValueOnce({
        result: {
          type: 'score',
          score: 2,
          confidence: 0.75,
          legend: {},
          probabilities: {}
        }
      } as never);

    await cells.queue(db, table, [buyer.id, tier.id, score.id]);
    await run(table);

    const entities = db
      .select({ fieldId: cellTable.fieldId, metadata: cellTable.metadata })
      .from(cellTable)
      .where(
        and(
          eq(cellTable.itemId, items.ada),
          inArray(cellTable.fieldId, [buyer.id, tier.id, score.id])
        )
      )
      .all();
    const [{ values }] = rows.read(
      db,
      table,
      [buyer, tier, score],
      [items.ada]
    );
    const byField = Object.fromEntries(
      entities.map((entity) => [
        entity.fieldId,
        { value: values[entity.fieldId], metadata: entity.metadata }
      ])
    );

    expect(byField).toEqual({
      [buyer.id]: { value: true, metadata: { confidence: 0.8 } },
      [tier.id]: { value: 'A', metadata: { confidence: 0.9 } },
      [score.id]: { value: 50, metadata: { confidence: 0.75 } }
    });
  });
});

describe('Action columns', () => {
  const handle = vi.mocked(webhook.handle);

  const createWebhook = (
    table: string,
    metadata: Record<string, unknown>,
    position = 1
  ) =>
    save({
      name: 'Webhook',
      type: 'action_webhook',
      control: 'boolean',
      runnable: true,
      metadata,
      position,
      workspaceId: 'w1',
      tableId: table
    });

  const hook = (content: Record<string, string>) => ({
    endpoint: 'https://example.com/hook',
    content: Object.entries(content).map(([key, value]) => ({ key, value }))
  });

  beforeEach(() => {
    handle.mockReset().mockResolvedValue({ value: true });
  });

  it('sends a row without waiting on the columns to its left it does not read', async () => {
    const { table } = await leads({ ada: 'CTO' });
    const role = await field(table, `What is {{field:${headline.id}}}?`);
    const action = await createWebhook(
      table,
      hook({ name: `{{field:${name.id}}}` })
    );

    await cells.queue(db, table, [role.id, action.id]);

    expect(
      (await dispatch(db, table)).requests.map(({ field }) => field)
    ).toEqual([role.id, action.id]);
  });

  it('sends two rows whose content reads the same, each on its own', async () => {
    const { table, items } = await leads({ ada: 'CTO', bob: 'CTO' });
    const action = await createWebhook(
      table,
      hook({ title: `{{field:${headline.id}}}` })
    );

    await cells.queue(db, table, [action.id], { items: [items.ada] });
    await run(table);
    await cells.queue(db, table, [action.id], { items: [items.bob] });
    await run(table);

    expect(handle).toHaveBeenCalledTimes(2);
  });

  it('posts each row as JSON, a key to the value of each column picked', async () => {
    const { table, items } = await leads({ ada: 'CTO' });
    const title = await field(table, `{{field:${headline.id}}}`);
    const country = await save({
      name: 'Country',
      type: 'static',
      control: 'text',
      position: 1,
      workspaceId: 'w1',
      tableId: table
    });
    const action = await createWebhook(
      table,
      hook({
        name: `{{field:${name.id}}}`,
        title: `{{field:${title.id}}}`,
        missing: `{{field:${country.id}}}`
      }),
      2
    );

    await cells.queue(db, table, [title.id, action.id]);
    await run(table);

    expect(handle).toHaveBeenCalledWith(
      db,
      expect.objectContaining({ endpoint: 'https://example.com/hook' }),
      {
        name: 'ada',
        title: 'CTO',
        missing: null
      }
    );
    expect(await read(action)).toEqual({
      [items.ada]: { state: 'done', value: true }
    });
  });

  it('sends text typed for a key, with the columns it names filled in', async () => {
    const { table } = await leads({ ada: 'CTO' });
    const action = await createWebhook(
      table,
      hook({
        source: ' RowSurf ',
        note: `Ada is {{field:${headline.id}}}`,
        empty: ''
      })
    );

    await cells.queue(db, table, [action.id]);
    await run(table);

    expect(handle).toHaveBeenCalledWith(db, expect.anything(), {
      source: 'RowSurf',
      note: 'Ada is CTO',
      empty: null
    });
  });

  it('never sends the same row twice from one column, though another column sends its own', async () => {
    const { table } = await leads({ ada: 'CTO' });
    const action = await createWebhook(
      table,
      hook({ name: `{{field:${name.id}}}` })
    );

    await cells.queue(db, table, [action.id]);
    await run(table);
    await cells.queue(db, table, [action.id], { force: true });
    await run(table);

    expect(handle).toHaveBeenCalledTimes(1);

    const column = await createWebhook(
      table,
      hook({ name: `{{field:${name.id}}}` }),
      2
    );

    await cells.queue(db, table, [column.id]);
    await run(table);

    expect(handle).toHaveBeenCalledTimes(2);
  });

  it('runs no more than its provider takes of a column at once, apart from any other column', async () => {
    const { table } = await leads(people(12));
    const first = await createWebhook(
      table,
      hook({ name: `{{field:${name.id}}}` })
    );
    const second = await createWebhook(
      table,
      {
        ...hook({ name: `{{field:${name.id}}}` }),
        endpoint: 'https://example.com/other'
      },
      2
    );
    const { promise, resolve } = Promise.withResolvers<void>();
    const counts = new Map<string, number>();
    const peaks = new Map<string, number>();

    handle.mockImplementation(async (_, { endpoint }) => {
      const active = (counts.get(endpoint) ?? 0) + 1;

      counts.set(endpoint, active);
      peaks.set(endpoint, Math.max(peaks.get(endpoint) ?? 0, active));
      await promise;
      counts.set(endpoint, (counts.get(endpoint) ?? 1) - 1);
      return { value: true };
    });

    await cells.queue(db, table, [first.id, second.id]);
    engine.schedule(db, [table]);

    const work = engine.settle();

    await vi.waitFor(() =>
      expect(handle).toHaveBeenCalledTimes(webhook.capacity.concurrent * 2)
    );
    resolve();
    await work;

    expect(Object.fromEntries(peaks)).toEqual({
      'https://example.com/hook': webhook.capacity.concurrent,
      'https://example.com/other': webhook.capacity.concurrent
    });
    expect(handle).toHaveBeenCalledTimes(24);
  });

  it('keeps no more of a column in flight than ten times what its provider takes at once, sending the rest as they settle', async () => {
    const { table } = await leads(people(webhook.capacity.concurrent * 10 + 1));
    const action = await createWebhook(
      table,
      hook({ name: `{{field:${name.id}}}` })
    );
    const { signal } = new AbortController();

    await cells.queue(db, table, [action.id]);

    const first = await dispatch(db, table);

    expect(first.requests).toHaveLength(webhook.capacity.concurrent * 10);

    for (const request of first.requests) await runRequest(db, request, signal);

    expect(await run(table)).toEqual({ cells: 1, queried: 1 });
    expect(handle).toHaveBeenCalledTimes(webhook.capacity.concurrent * 10 + 1);
  });

  it('asks an HTTP request again once its request changes', async () => {
    const { table, items } = await leads({ ada: 'CTO' });
    const action = await save({
      name: 'Lookup',
      type: 'action_http',
      control: 'json',
      runnable: true,
      metadata: {
        integration: id(30),
        method: 'GET',
        path: '/people',
        content: [{ key: 'name', value: `{{field:${name.id}}}` }]
      },
      position: 1,
      workspaceId: 'w1',
      tableId: table
    });

    vi.mocked(http.handle)
      .mockReset()
      .mockResolvedValue({ value: { result: 'first' } });
    await cells.queue(db, table, [action.id]);
    await run(table);
    await cells.queue(db, table, [action.id], { force: true });
    await run(table);

    expect(http.handle).toHaveBeenCalledTimes(1);

    db.update(fieldTable)
      .set({
        metadata: {
          ...action.metadata,
          path: '/leads'
        }
      })
      .where(eq(fieldTable.id, action.id))
      .run();
    vi.mocked(http.handle).mockResolvedValue({ value: { result: 'second' } });
    await cells.queue(db, table, [action.id], { force: true });
    await run(table);

    expect(http.handle).toHaveBeenCalledTimes(2);
    expect(await read(action)).toEqual({
      [items.ada]: { state: 'done', value: { result: 'second' } }
    });
  });

  it("fills an HTTP request's path from the row, asking again once a value it reads changes, and fails a row with none without asking", async () => {
    const { table, items } = await leads({ ada: 'CTO', bob: '' });
    const action = await save({
      name: 'Lookup',
      type: 'action_http',
      control: 'json',
      runnable: true,
      metadata: {
        integration: id(30),
        method: 'GET',
        path: `/roles/{{field:${headline.id}}}`,
        content: []
      },
      position: 1,
      workspaceId: 'w1',
      tableId: table
    });
    const paths = () =>
      vi.mocked(http.handle).mock.calls.map(([, { path }]) => path);

    vi.mocked(http.handle)
      .mockReset()
      .mockResolvedValue({ value: { result: 'ok' } });
    await cells.queue(db, table, [action.id]);
    await run(table);

    expect(paths()).toEqual(['/roles/CTO']);
    expect(await read(action)).toEqual({
      [items.ada]: { state: 'done', value: { result: 'ok' } },
      [items.bob]: { state: 'error', error: 'The path needs Headline' }
    });

    cells.write(db, headline, [{ item: items.ada, value: 'CEO' }]);
    await cells.queue(db, table, [action.id], {
      force: true,
      items: [items.ada]
    });
    await run(table);

    expect(paths()).toEqual(['/roles/CTO', '/roles/CEO']);
  });

  it('holds what an HTTP request answered', async () => {
    const { table, items } = await leads({ ada: 'CTO', bob: 'CEO' });
    const action = await save({
      name: 'Lookup',
      type: 'action_http',
      control: 'json',
      runnable: true,
      metadata: {
        integration: id(30),
        method: 'GET',
        path: '/people',
        content: [{ key: 'name', value: `{{field:${name.id}}}` }]
      },
      position: 1,
      workspaceId: 'w1',
      tableId: table
    });

    vi.mocked(http.handle).mockImplementation(async (_, __, content) => ({
      value: content.name === 'ada' ? { company: 'Acme' } : null
    }));

    await cells.queue(db, table, [action.id]);
    await run(table);

    expect(await read(action)).toEqual({
      [items.ada]: { state: 'done', value: { company: 'Acme' } },
      [items.bob]: { state: 'done', value: null }
    });

    const cell = db
      .select()
      .from(cellTable)
      .where(
        and(eq(cellTable.fieldId, action.id), eq(cellTable.itemId, items.ada))
      )
      .get()!;

    expect(cell.metadata).toBeNull();
  });

  it('passes each value an HTTP request answered on to the columns showing it', async () => {
    const { table, items } = await leads({ ada: 'CTO' });
    const action = await save({
      name: 'Lookup',
      type: 'action_http',
      control: 'json',
      runnable: true,
      metadata: {
        integration: id(30),
        method: 'GET',
        path: '/people',
        content: [{ key: 'name', value: `{{field:${name.id}}}` }]
      },
      position: 0,
      workspaceId: 'w1',
      tableId: table
    });
    const company = await save({
      name: 'Company',
      type: 'property',
      control: 'text',
      runnable: false,
      metadata: { field: action.id, property: 'data.company' },
      position: 1,
      workspaceId: 'w1',
      tableId: table
    });

    vi.mocked(http.handle)
      .mockReset()
      .mockResolvedValue({ value: { 'data.company': 'Acme', total: 3 } });

    await cells.queue(db, table, [action.id]);
    await run(table);

    expect(await read(company)).toEqual({
      [items.ada]: { state: 'done', value: 'Acme' }
    });
  });

  it("sends a picked column's own value, not its text", async () => {
    const { table, items } = await leads({ ada: 'CTO' });
    const flag = await save({
      name: 'OK',
      type: 'static',
      control: 'boolean',
      runnable: false,
      metadata: {},
      position: 0,
      workspaceId: 'w1',
      tableId: table
    });
    const action = await createWebhook(
      table,
      hook({ ok: `{{field:${flag.id}}}` })
    );

    cells.write(db, flag, [{ item: items.ada, value: true }]);
    await cells.queue(db, table, [action.id]);
    await run(table);

    expect(handle).toHaveBeenCalledWith(db, expect.anything(), { ok: true });
  });

  it('hands on row text as it is, tokens and all', async () => {
    const { table } = await leads({ ada: 'on {{context:date}}' });
    const action = await createWebhook(
      table,
      hook({ h: `{{field:${headline.id}}}` })
    );

    await cells.queue(db, table, [action.id]);
    await run(table);

    expect(handle).toHaveBeenCalledWith(db, expect.anything(), {
      h: 'on {{context:date}}'
    });
  });

  it('ends a send the app stopped in the middle of rather than repeat it, passing its row on, and sends the rest', async () => {
    const { table, items } = leads({ ada: 'CTO', bob: 'Chef', cy: 'Founder' });
    const destination = createTable('Sent');
    const action = createWebhook(table, hook({ name: `{{field:${name.id}}}` }));

    createRoute(table, destination.id);
    cells.queue(db, table, [action.id]);

    const ids = cells.batch(db, table, action.id, 2).map(({ id }) => id);

    cells.reserve(db, ids);
    cells.start(db, [ids[0]]);
    engine.start(db);
    await engine.settle();

    expect(handle).toHaveBeenCalledTimes(2);
    expect(read(action)).toEqual({
      [items.ada]: {
        state: 'error',
        error: expect.stringContaining('May have been sent')
      },
      [items.bob]: { state: 'done', value: true },
      [items.cy]: { state: 'done', value: true }
    });
    expect(listItems(destination.id)).toEqual(Object.values(items).sort());
  });

  it('sends a row a rate limit held back again once the app starts, as it never went out', async () => {
    const { table, items } = leads({ ada: 'CTO' });
    const action = createWebhook(table, hook({ name: `{{field:${name.id}}}` }));

    handle.mockRejectedValueOnce(new TooManyRequests('Slow down', 5));
    cells.queue(db, table, [action.id]);

    const { requests } = await dispatch(db, table);

    await expect(
      runRequest(db, requests[0], new AbortController().signal)
    ).rejects.toThrow('Slow down');

    engine.start(db);
    await engine.settle();

    expect(read(action)).toEqual({
      [items.ada]: { state: 'done', value: true }
    });
  });

  it('writes a failed delivery on its cell', async () => {
    const { table, items } = await leads({ ada: 'CTO' });
    const action = await createWebhook(
      table,
      hook({ name: `{{field:${name.id}}}` })
    );

    handle.mockRejectedValue(new Error('Endpoint said no'));
    await cells.queue(db, table, [action.id]);
    await run(table);

    expect(await read(action)).toEqual({
      [items.ada]: { state: 'error', error: 'Endpoint said no' }
    });
  });

  it('tries a delivery worth trying again until it is out of attempts, saying nothing of it once it gives up', async () => {
    const { table, items } = await leads({ ada: 'CTO' });
    const action = await createWebhook(
      table,
      hook({ name: `{{field:${name.id}}}` })
    );

    handle.mockRejectedValue(new TooManyRequests('Slow down', 5));
    await cells.queue(db, table, [action.id]);
    await run(table);

    expect(handle).toHaveBeenCalledTimes(attemptsMax);
    expect(await read(action)).toEqual({
      [items.ada]: { state: 'error', error: 'Something went wrong' }
    });
  });
});
