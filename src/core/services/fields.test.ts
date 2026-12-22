import { eq } from 'drizzle-orm';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

vi.mock('@/core/realtime', () => ({ publish: vi.fn() }));
vi.mock('@/core/ai/openai/api', async (actual) => {
  const { openaiApi } = await actual<typeof import('@/core/ai/openai/api')>();
  return { openaiApi: { capacity: openaiApi.capacity, object: vi.fn() } };
});
vi.mock('@/core/query/rows', async (original) => {
  const mod = await original<typeof import('@/core/query/rows')>();
  return {
    ...mod,
    query: { ...mod.query, match: vi.fn(() => undefined) }
  };
});

import { open, type Connection } from '@/core/database';
import { cell } from '@/shared/entities/cell';
import {
  field as fieldTable,
  type default as Field,
  type Script
} from '@/shared/entities/field';
import { item as itemTable } from '@/shared/entities/item';
import {
  table as tableEntity,
  type default as Table
} from '@/shared/entities/table';
import { workspace as workspaceTable } from '@/shared/entities/workspace';
import { openaiApi } from '@/core/ai/openai/api';
import { cells } from '@/core/records/cells';
import { rows } from '@/core/records/rows';
import { publish } from '@/core/realtime';
import { query } from '@/core/query/rows';

import type { Property } from '@/shared/fields/controls';

import service, { type Create } from './fields';
import tablesService from './tables';
import { id } from '@/shared/testing/id';

/** Against a real driver, since a column's counts are what the database tallies. */
let db: Connection;

const mine = { workspace: 'w1' };

const table = (workspace = 'w1') => {
  const entity = db
    .insert(tableEntity)
    .values({ name: 'Leads', workspaceId: workspace })
    .returning()
    .get();

  rows.sync(db, entity.id);

  return entity;
};

const ai = (table: string, prompt: string, name = 'Fit'): Create => ({
  table,
  name,
  type: 'research',
  control: 'text',
  metadata: { prompt }
});

const formula = (table: string, script: Script, name = 'Band'): Create => ({
  table,
  name,
  type: 'formula',
  control: 'select',
  metadata: { script, options: ['Small', 'Large'] }
});

const manual = (table: string, name = 'Notes'): Create => ({
  table,
  name,
  type: 'static',
  control: 'text'
});

/** Items in the table. */
const add = (target: Table, names: string[]) => {
  const items = db
    .insert(itemTable)
    .values(names.map(() => ({ workspaceId: 'w1' })))
    .returning()
    .all();
  const ids = items.map(({ id }) => id);

  rows.add(db, 'w1', target.id, ids);

  return ids;
};

/** Each of a field's cells' states, by item. */
const states = (column: Field) =>
  Object.fromEntries(
    db
      .select({ itemId: cell.itemId, state: cell.state })
      .from(cell)
      .where(eq(cell.fieldId, column.id))
      .all()
      .map(({ itemId, state }) => [itemId, state])
  );

/** Runs a field's queued cells to the given value, as the listener would. */
const settle = (column: Field, value: string) => {
  const list = cells.batch(db, column.tableId, column.id, 100);

  cells.reserve(
    db,
    list.map(({ id }) => id)
  );
  cells.start(
    db,
    list.map(({ id }) => id)
  );

  cells.end(
    db,
    column,
    list.map(({ id, itemId }) => ({
      id,
      item: itemId,
      result: {
        state: 'done',
        value,
        metadata: { reasoning: 'r' },
        hash: value
      }
    }))
  );
};

const readField = (fieldId: string) =>
  db.select().from(fieldTable).where(eq(fieldTable.id, fieldId)).get()!;

beforeEach(() => {
  vi.clearAllMocks();

  db = open(':memory:');

  db.insert(workspaceTable)
    .values([
      { id: 'w1', name: 'RowSurf' },
      { id: 'w2', name: 'Other' }
    ])
    .run();
});

afterEach(() => {
  db.$client.close();
});

describe('fields', () => {
  it("gets a column of the workspace's, and none of another's", async () => {
    const leads = await table();
    const notes = await service.create(db, mine, manual(leads.id));

    expect(await service.get(db, notes.id, mine)).toMatchObject({
      name: 'Notes',
      tableId: leads.id
    });
    expect(() =>
      service.get(db, notes.id, { ...mine, workspace: 'w2' })
    ).toThrow('not found');
  });

  it('counts only the rows the filters pick out', async () => {
    const leads = await table();
    const [ada] = await add(leads, ['ada', 'bob']);
    const where = { query: 'ada' };
    const notes = await service.create(db, mine, manual(leads.id));
    const opts = { table: leads.id, fields: [notes.id] };

    vi.mocked(query.match).mockReturnValueOnce([ada]);

    const counts = await service.counts(db, mine, { ...opts, where });

    expect(query.match).toHaveBeenCalledWith(db, mine, leads.id, where);
    expect(counts.get(notes.id)).toMatchObject({ empty: 1 });
    expect((await service.counts(db, mine, opts)).get(notes.id)).toMatchObject({
      empty: 2
    });
  });

  it("appends a column to the table's, and lists them left to right", async () => {
    const leads = await table();

    const a = await service.create(db, mine, ai(leads.id, 'Is this a fit?'));
    const b = await service.create(db, mine, manual(leads.id));

    expect([a.position, b.position]).toEqual([0, 1]);
    expect([a.runnable, b.runnable]).toEqual([true, false]);

    const data = await service.list(db, mine, { table: leads.id });

    expect(data.map(({ id }) => id)).toEqual([a.id, b.id]);
  });

  it("matches a file's headers to typed-into columns of the same name, in any case, and makes the rest", async () => {
    const target = table();
    const notes = await service.create(db, mine, manual(target.id));

    await service.create(db, mine, {
      table: target.id,
      name: 'Fit',
      type: 'action_webhook',
      control: 'boolean',
      metadata: {
        endpoint: 'https://example.com',
        content: [{ key: 'name', value: 'Ada' }]
      }
    });

    const columns = await service.ensure(db, mine, {
      table: target.id,
      headers: [' NOTES ', 'Fit', '', 'fit']
    });

    expect(columns.map(({ name, type }) => [name, type])).toEqual([
      ['Notes', 'static'],
      ['Fit', 'static'],
      ['Column 3', 'static'],
      ['Fit', 'static']
    ]);
    expect(columns[0].id).toBe(notes.id);
    expect(columns[3].id).toBe(columns[1].id);
  });

  it('makes no columns for a file whose first line names none', async () => {
    const target = table();

    await expect(
      service.ensure(db, mine, { table: target.id, headers: ['', ' '] })
    ).rejects.toThrow('names no columns');
    expect(service.list(db, mine, { table: target.id })).toEqual([]);
  });

  it("leaves another workspace's table alone", async () => {
    const leads = await table();
    await service.create(db, mine, ai(leads.id, 'Is this a fit?'));

    expect(
      await service.list(db, { ...mine, workspace: 'w2' }, { table: leads.id })
    ).toEqual([]);
  });

  it('reads only columns to its left, in its own table', async () => {
    const leads = await table();
    const others = await table();
    const left = await service.create(db, mine, manual(leads.id));
    const elsewhere = await service.create(db, mine, manual(others.id));
    const fit = await service.create(
      db,
      mine,
      ai(leads.id, 'Given {{field:' + left.id + '}}')
    );

    await expect(
      service.create(db, mine, ai(leads.id, `Given {{field:${elsewhere.id}}}`))
    ).rejects.toThrow('must be a column to the left');
    expect(
      (
        await service.update(db, mine, {
          id: left.id,
          metadata: { prompt: `{{field:${fit.id}}}` }
        })
      ).metadata
    ).toEqual({});
    await expect(
      service.update(db, mine, {
        id: fit.id,
        metadata: { prompt: `{{field:${fit.id}}}` }
      })
    ).rejects.toThrow('must be a column to the left');
  });

  it("keeps only the metadata its type and control take, dropping a control's when it changes", async () => {
    const leads = await table();
    const fit = await service.create(db, mine, {
      ...ai(leads.id, 'Is this a fit?'),
      control: 'select',
      metadata: { prompt: 'Is this a fit?', options: ['Yes'], colour: 'red' }
    });

    expect(fit.metadata).toEqual({
      prompt: 'Is this a fit?',
      options: ['Yes']
    });
    expect(
      (await service.update(db, mine, { id: fit.id, control: 'text' })).metadata
    ).toEqual({ prompt: 'Is this a fit?' });
  });

  it('deletes what reads a column along with it, and what reads those', async () => {
    const leads = await table();
    const notes = await service.create(db, mine, manual(leads.id));
    const fit = await service.create(
      db,
      mine,
      ai(leads.id, `{{field:${notes.id}}}`, 'Fit')
    );
    await service.create(db, mine, ai(leads.id, `{{field:${fit.id}}}`, 'Why'));
    const other = await service.create(db, mine, manual(leads.id, 'Other'));

    await service.remove(db, notes.id, mine);

    expect(
      (await service.list(db, mine, { table: leads.id })).map(({ id }) => id)
    ).toEqual([other.id]);
  });

  it("marks an AI column's values stale when what it asks changes, and only then", async () => {
    const leads = await table();
    const [ada] = await add(leads, ['ada']);
    const fit = await service.create(db, mine, ai(leads.id, 'Is this a fit?'));

    await cells.queue(db, leads.id, [fit.id]);
    await settle(fit, 'Yes');

    await service.update(db, mine, { id: fit.id, name: 'Fit?' });
    expect(await states(fit)).toEqual({ [ada]: 'done' });

    await service.update(db, mine, {
      id: fit.id,
      metadata: { prompt: 'Is this a fit for us?' }
    });
    expect(await states(fit)).toEqual({ [ada]: 'stale' });
    expect(publish).toHaveBeenCalledWith('w1', 'field');
  });

  it("marks a formula's values stale when its code changes, and not when only its description does", async () => {
    const leads = await table();
    const [ada] = await add(leads, ['ada']);
    const title = await service.create(db, mine, manual(leads.id, 'Title'));
    const mock = vi.mocked(openaiApi.object).mockResolvedValue({
      code: `{{field:${title.id}}} === 'CTO' ? 'Large' : 'Small'`
    });
    const field = await service.create(
      db,
      mine,
      formula(leads.id, {
        prompt: `Large for a {{field:${title.id}}} of CTO`,
        code: ''
      })
    );

    await cells.queue(db, leads.id, [field.id]);
    await settle(field, 'Large');

    await service.update(db, mine, {
      id: field.id,
      metadata: {
        script: { prompt: `Large when {{field:${title.id}}} is CTO` }
      }
    });
    expect(mock).toHaveBeenCalledTimes(2);
    expect(await states(field)).toEqual({ [ada]: 'done' });

    mock.mockResolvedValue({
      code: `{{field:${title.id}}} === 'CEO' ? 'Large' : 'Small'`
    });
    await service.update(db, mine, {
      id: field.id,
      metadata: {
        script: { prompt: `Large when {{field:${title.id}}} is CEO` }
      }
    });
    expect(await states(field)).toEqual({ [ada]: 'stale' });
  });

  it('writes a described condition as JavaScript once, keeps it while the description and what it reads hold, copies included, and rejects one that reads nothing, quotes a column or does not compile', async () => {
    const leads = await table();
    const title = await service.create(db, mine, manual(leads.id, 'Title'));
    const mock = vi
      .mocked(openaiApi.object)
      .mockResolvedValue({ code: `{{field:${title.id}}} === 'CTO'` });
    const fit = await service.create(db, mine, {
      ...ai(leads.id, 'Is this a fit?'),
      condition: { prompt: `{{field:${title.id}}} is CTO`, code: '' }
    });

    expect(fit.condition).toEqual({
      prompt: `{{field:${title.id}}} is CTO`,
      code: `{{field:${title.id}}} === 'CTO'`,
      hash: expect.any(String)
    });
    expect(mock.mock.calls[0][1]).toContain(
      'true when the column should run on the row'
    );

    await service.update(db, mine, { id: fit.id, condition: fit.condition });
    await service.create(db, mine, {
      ...ai(leads.id, 'Is this a fit?', 'Copy'),
      condition: fit.condition
    });
    expect(mock).toHaveBeenCalledTimes(1);

    await expect(
      service.update(db, mine, {
        id: fit.id,
        condition: { code: `{{field:${title.id}}} ===` }
      })
    ).rejects.toThrow("Fit's condition: It isn't valid JavaScript");
    await expect(
      service.update(db, mine, {
        id: fit.id,
        condition: { code: `'{{field:${title.id}}}' === 'CTO'` }
      })
    ).rejects.toThrow(
      'condition.code: Use a column as a value, outside quotes'
    );
    await expect(
      service.update(db, mine, { id: fit.id, condition: { code: 'true' } })
    ).rejects.toThrow('condition.code: It needs to read a column');
  });

  it('writes a described condition again when a column it reads changes shape, and not when it is renamed', async () => {
    const leads = await table();
    const fit = await service.create(db, mine, {
      table: leads.id,
      name: 'Fit',
      type: 'decision',
      control: 'select',
      metadata: { prompt: 'Is this a fit?', options: ['Good fit', 'Bad fit'] }
    });
    const mock = vi
      .mocked(openaiApi.object)
      .mockResolvedValue({ code: `{{field:${fit.id}}} === 'Good fit'` });
    const field = await service.create(db, mine, {
      ...ai(leads.id, 'Is this a fit?', 'Pitch'),
      condition: { prompt: `{{field:${fit.id}}} is a good fit`, code: '' }
    });

    await service.update(db, mine, { id: fit.id, name: 'Fitness' });
    expect(mock).toHaveBeenCalledTimes(1);

    await service.update(db, mine, {
      id: fit.id,
      metadata: { options: ['Fit', 'No fit'] }
    });
    expect(mock).toHaveBeenCalledTimes(2);
    expect(readField(field.id).condition?.hash).not.toBe(field.condition?.hash);
  });

  it('refuses to save when a column it writes changed while it was worked out, saving nothing', async () => {
    const leads = await table();
    const fit = await service.create(db, mine, {
      table: leads.id,
      name: 'Fit',
      type: 'decision',
      control: 'select',
      metadata: { prompt: 'Is this a fit?', options: ['Good fit', 'Bad fit'] }
    });
    const mock = vi
      .mocked(openaiApi.object)
      .mockResolvedValue({ code: `{{field:${fit.id}}} === 'Good fit'` });
    const field = await service.create(db, mine, {
      ...ai(leads.id, 'Is this a fit?', 'Pitch'),
      condition: { prompt: `{{field:${fit.id}}} is a good fit`, code: '' }
    });

    mock.mockImplementation(async () => {
      db.update(fieldTable)
        .set({
          metadata: { prompt: 'Is this a match?' },
          version: field.version + 1
        })
        .where(eq(fieldTable.id, field.id))
        .run();

      return { code: `{{field:${fit.id}}} === 'Fit'` };
    });

    await expect(
      service.update(db, mine, {
        id: fit.id,
        metadata: { options: ['Fit', 'No fit'] }
      })
    ).rejects.toThrow('Pitch changed while saving: try again');
    expect(readField(fit.id)).toMatchObject({
      metadata: { options: ['Good fit', 'Bad fit'] }
    });
    expect(readField(field.id)).toMatchObject({
      metadata: { prompt: 'Is this a match?' }
    });
  });

  it('refuses to save when a column it reads changes, or a column reading it is added, while it is worked out', async () => {
    const leads = await table();
    const fit = await service.create(db, mine, {
      table: leads.id,
      name: 'Fit',
      type: 'decision',
      control: 'select',
      metadata: { prompt: 'Is this a fit?', options: ['Good fit', 'Bad fit'] }
    });
    const mock = vi.mocked(openaiApi.object).mockImplementation(async () => {
      db.update(fieldTable)
        .set({
          metadata: { prompt: 'Is this a match?', options: ['Fit'] },
          version: fit.version + 1
        })
        .where(eq(fieldTable.id, fit.id))
        .run();

      return { code: `{{field:${fit.id}}} === 'Good fit'` };
    });

    await expect(
      service.create(db, mine, {
        ...ai(leads.id, 'Is this a fit?', 'Pitch'),
        condition: { prompt: `{{field:${fit.id}}} is a good fit`, code: '' }
      })
    ).rejects.toThrow('Fit changed while saving: try again');

    mock.mockResolvedValue({ code: `{{field:${fit.id}}} === 'Fit'` });

    const field = await service.create(db, mine, {
      ...ai(leads.id, 'Is this a fit?', 'Pitch'),
      condition: { prompt: `{{field:${fit.id}}} is a good fit`, code: '' }
    });

    mock.mockImplementation(async () => {
      await service.create(
        db,
        mine,
        ai(leads.id, `{{field:${fit.id}}}`, 'Note')
      );

      return { code: `{{field:${fit.id}}} === 'Yes'` };
    });

    await expect(
      service.update(db, mine, {
        id: fit.id,
        metadata: { options: ['Yes', 'No'] }
      })
    ).rejects.toThrow('Note was added while saving: try again');
    expect(readField(field.id)).toMatchObject({
      condition: { code: `{{field:${fit.id}}} === 'Fit'` }
    });
  });

  it("refuses to delete a column another column's condition reads", async () => {
    const leads = await table();
    const fit = await service.create(db, mine, ai(leads.id, 'Is this a fit?'));
    const field = await service.create(db, mine, {
      ...ai(leads.id, 'Is this a fit?', 'Pitch'),
      condition: { code: `{{field:${fit.id}}} === 'Yes'` }
    });

    expect(() => service.remove(db, fit.id, mine)).toThrow(
      'Change the condition of Pitch before deleting Fit'
    );

    await service.update(db, mine, { id: field.id, condition: null });
    service.remove(db, fit.id, mine);

    expect(service.list(db, mine, { table: leads.id }).map(({ id }) => id)).toEqual([
      field.id
    ]);
  });

  it('writes a described formula once for what its column holds, keeps it on copies that bring their code, and writes it again when that or a column it reads changes', async () => {
    const leads = await table();
    const fit = await service.create(db, mine, ai(leads.id, 'Is this a fit?'));
    const mock = vi
      .mocked(openaiApi.object)
      .mockResolvedValue({ code: `{{field:${fit.id}}} ? 'Large' : 'Small'` });
    const field = await service.create(
      db,
      mine,
      formula(leads.id, { prompt: `Large when {{field:${fit.id}}}`, code: '' })
    );
    const script = field.metadata.script as Script;

    expect(script).toEqual({
      prompt: `Large when {{field:${fit.id}}}`,
      code: `{{field:${fit.id}}} ? 'Large' : 'Small'`,
      hash: expect.any(String)
    });

    await service.create(db, mine, formula(leads.id, script, 'Copy'));
    expect(mock).toHaveBeenCalledTimes(1);

    const fieldCopy = await service.create(
      db,
      mine,
      formula(leads.id, { ...script, code: '' }, 'Draft')
    );

    expect(mock).toHaveBeenCalledTimes(2);
    expect((fieldCopy.metadata.script as Script).code).toBe(script.code);

    const result = await service.update(db, mine, {
      id: field.id,
      metadata: { options: ['Small', 'Mid', 'Large'] }
    });

    expect(mock).toHaveBeenCalledTimes(3);

    await service.update(db, mine, { id: fit.id, control: 'number' });
    expect(mock).toHaveBeenCalledTimes(6);
    expect((readField(field.id).metadata.script as Script).hash).not.toBe(
      (result.metadata.script as Script).hash
    );
  });

  it('refuses code that reads more than its description names, reads no column, or quotes a column, whatever hash it comes with', async () => {
    const leads = await table();
    const title = await service.create(db, mine, manual(leads.id, 'Title'));
    const company = await service.create(db, mine, manual(leads.id, 'Company'));
    const mock = vi.mocked(openaiApi.object).mockResolvedValue({
      code: `{{field:${title.id}}} === 'CTO' ? 'Large' : 'Small'`
    });
    const field = await service.create(
      db,
      mine,
      formula(leads.id, {
        prompt: `Large for a {{field:${title.id}}} of CTO`,
        code: ''
      })
    );

    await expect(
      service.create(
        db,
        mine,
        formula(leads.id, {
          ...(field.metadata.script as Script),
          code: `'{{field:${title.id}}}' === 'CTO' ? 'Large' : 'Small'`
        })
      )
    ).rejects.toThrow(
      "Band's formula: Use a column as a value, outside quotes"
    );

    mock.mockResolvedValue({
      code: `{{field:${company.id}}} ? 'Large' : 'Small'`
    });

    await expect(
      service.create(
        db,
        mine,
        formula(leads.id, {
          prompt: `Large for a {{field:${title.id}}}`,
          code: ''
        })
      )
    ).rejects.toThrow(
      `Band's formula: It reads {{field:${company.id}}}, which its description doesn't name`
    );

    mock.mockResolvedValue({ code: "'Small'" });

    await expect(
      service.create(
        db,
        mine,
        formula(leads.id, {
          prompt: `Large for a {{field:${title.id}}}`,
          code: ''
        })
      )
    ).rejects.toThrow("Band's formula: It needs to read a column");
  });

  it('writes the JavaScript once more when its first draft is refused, telling the writer why', async () => {
    const leads = await table();
    const title = await service.create(db, mine, manual(leads.id, 'Title'));
    const mock = vi
      .mocked(openaiApi.object)
      .mockResolvedValueOnce({
        code: `({{field:${title.id}}} === 'CTO' ? 'Large' : 'Small'`
      })
      .mockResolvedValueOnce({
        code: `{{field:${title.id}}} === 'CTO' ? 'Large' : 'Small'`
      });
    const field = await service.create(
      db,
      mine,
      formula(leads.id, {
        prompt: `Large for a {{field:${title.id}}} of CTO`,
        code: ''
      })
    );

    expect((field.metadata.script as Script).code).toBe(
      `{{field:${title.id}}} === 'CTO' ? 'Large' : 'Small'`
    );
    expect(mock).toHaveBeenCalledTimes(2);
    expect(mock.mock.calls[1][3]).toContain("It isn't valid JavaScript");
  });

  it('keeps a formula written in JavaScript as written, without the description it had', async () => {
    const leads = await table();
    const title = await service.create(db, mine, manual(leads.id, 'Title'));

    vi.mocked(openaiApi.object).mockResolvedValue({
      code: `{{field:${title.id}}} ? 'Large' : 'Small'`
    });

    const field = await service.create(
      db,
      mine,
      formula(leads.id, {
        prompt: `Large for any {{field:${title.id}}}`,
        code: ''
      })
    );
    const result = await service.update(db, mine, {
      id: field.id,
      metadata: {
        script: { code: `{{field:${title.id}}} === 'CTO' ? 'Large' : 'Small'` }
      }
    });

    expect(result.metadata.script).toEqual({
      code: `{{field:${title.id}}} === 'CTO' ? 'Large' : 'Small'`
    });
  });

  it('tells the writer what an AI context entry its description names holds', async () => {
    const leads = await table();
    const title = await service.create(db, mine, manual(leads.id, 'Title'));
    const mock = vi.mocked(openaiApi.object).mockResolvedValue({
      code: `{{context:icp}}?.includes({{field:${title.id}}}) ? 'Large' : 'Small'`
    });

    await service.create(
      db,
      mine,
      formula(leads.id, {
        prompt: `Large when the {{context:icp}} names their {{field:${title.id}}}`,
        code: ''
      })
    );

    expect(mock.mock.calls[0][3]).toContain(
      '"{{context:icp}}":\n  title: icp\n  type: string'
    );
  });

  it('lists which columns the table runs on new rows, keeping static ones off', async () => {
    const leads = await table();
    const fit = await service.create(db, mine, ai(leads.id, 'Is this a fit?'));
    const notes = await service.create(db, mine, manual(leads.id));

    await tablesService.update(db, mine, {
      id: leads.id,
      auto: [fit.id, notes.id, id(9)]
    });

    expect(
      (await service.list(db, mine, { table: leads.id })).map(
        ({ id, auto }) => [id, auto]
      )
    ).toEqual([
      [fit.id, true],
      [notes.id, false]
    ]);
  });
});

describe('Property columns', () => {
  const funding = (table: string): Create => ({
    table,
    name: 'Funding',
    type: 'research',
    control: 'object',
    metadata: {
      prompt: 'Funding of the company',
      properties: [
        { name: 'Round', control: 'select', options: ['Seed', 'Series A'] },
        { name: 'Raised', control: 'number' }
      ]
    }
  });

  const columnOf = (
    table: string,
    source: Field,
    property: Property
  ): Create => ({
    table,
    name: 'Anything',
    type: 'property',
    control: 'text',
    metadata: { field: source.id, property: property.id }
  });

  const values = async (field: Field) =>
    Object.fromEntries(
      (await rows.values(db, field)).map(({ item, value }) => [item, value])
    );

  it('gives each property an id, and asks for properties with names of their own', async () => {
    const leads = await table();
    const made = await service.create(db, mine, funding(leads.id));

    expect(made.metadata.properties).toEqual([
      {
        id: expect.any(String),
        name: 'Round',
        control: 'select',
        options: ['Seed', 'Series A']
      },
      { id: expect.any(String), name: 'Raised', control: 'number' }
    ]);
    await expect(
      service.create(db, mine, {
        ...funding(leads.id),
        metadata: { prompt: 'Funding', properties: [] }
      })
    ).rejects.toThrow('A column needs properties');
    await expect(
      service.create(db, mine, {
        ...funding(leads.id),
        metadata: {
          prompt: 'Funding',
          properties: [
            { name: 'Round', control: 'text' },
            { name: 'Round', control: 'number' }
          ]
        }
      })
    ).rejects.toThrow('Each property needs its own name');
  });

  it('shows a property in a column after its own, named, typed and filled from it', async () => {
    const leads = await table();
    const [ada, bob] = await add(leads, ['ada', 'bob']);
    const source = await service.create(db, mine, funding(leads.id));
    await service.create(db, mine, manual(leads.id));
    const [round, raised] = source.metadata.properties as Property[];

    await rows.write(db, source, [
      { item: ada, value: { [round.id]: 'Seed', [raised.id]: 2 } },
      { item: bob, value: { [round.id]: null, [raised.id]: 5 } }
    ]);

    const stage = await service.create(
      db,
      mine,
      columnOf(leads.id, source, round)
    );
    const amount = await service.create(
      db,
      mine,
      columnOf(leads.id, source, raised)
    );

    expect(stage).toMatchObject({
      name: 'Round',
      type: 'property',
      control: 'select',
      runnable: false,
      metadata: {
        field: source.id,
        property: round.id,
        options: ['Seed', 'Series A']
      }
    });
    expect(
      (await service.list(db, mine, { table: leads.id })).map(
        ({ name }) => name
      )
    ).toEqual(['Funding', 'Round', 'Raised', 'Notes']);
    expect(await values(stage)).toEqual({ [ada]: 'Seed', [bob]: null });
    expect(await values(amount)).toEqual({ [ada]: 2, [bob]: 5 });
    await expect(
      service.create(db, mine, {
        ...columnOf(leads.id, source, round),
        metadata: { field: source.id, property: id(99) }
      })
    ).rejects.toThrow('Funding has nothing for this column to show');
  });

  it('keeps a property column as its property is, refilled when its type changes and its described readers written again, and only moved by hand', async () => {
    const leads = await table();
    const [ada] = await add(leads, ['ada']);
    const source = await service.create(db, mine, funding(leads.id));
    const [round, raised] = source.metadata.properties as Property[];

    await rows.write(db, source, [
      { item: ada, value: { [round.id]: 'Seed', [raised.id]: 2 } }
    ]);

    const stage = await service.create(
      db,
      mine,
      columnOf(leads.id, source, round)
    );
    const amount = await service.create(
      db,
      mine,
      columnOf(leads.id, source, raised)
    );
    const mock = vi
      .mocked(openaiApi.object)
      .mockResolvedValue({ code: `{{field:${stage.id}}} === 'Seed'` });
    const field = await service.create(
      db,
      mine,
      formula(leads.id, {
        prompt: `Small while {{field:${stage.id}}} is Seed`,
        code: ''
      })
    );

    await service.update(db, mine, {
      id: source.id,
      metadata: {
        properties: [
          {
            ...round,
            name: 'Stage',
            options: ['Seed', 'Series A', 'Series B']
          },
          { ...raised, control: 'text' }
        ]
      }
    });

    expect(mock).toHaveBeenCalledTimes(2);
    expect((readField(field.id).metadata.script as Script).hash).not.toBe(
      (field.metadata.script as Script).hash
    );

    expect(readField(stage.id)).toMatchObject({
      name: 'Stage',
      control: 'select',
      metadata: { options: ['Seed', 'Series A', 'Series B'] }
    });
    expect(readField(amount.id)).toMatchObject({
      name: 'Raised',
      control: 'text'
    });
    expect(await values(stage)).toEqual({ [ada]: 'Seed' });
    expect(await values(amount)).toEqual({ [ada]: '2' });

    await expect(
      service.update(db, mine, { id: stage.id, name: 'Round' })
    ).rejects.toThrow('Stage changes with the column it reads');
    await expect(
      service.update(db, mine, { id: stage.id, move: 2 })
    ).resolves.toMatchObject({ position: 2 });
    await expect(
      service.update(db, mine, { id: stage.id })
    ).resolves.toMatchObject({ name: 'Stage' });
    await expect(
      service.update(db, mine, {
        id: source.id,
        metadata: { properties: [{ ...raised, control: 'text' }] }
      })
    ).rejects.toThrow('Delete the Stage column before removing what it shows');
    await expect(
      service.update(db, mine, { id: source.id, control: 'text' })
    ).rejects.toThrow('before removing what it shows');

    await service.remove(db, source.id, mine);

    expect(
      db.select().from(fieldTable).where(eq(fieldTable.type, 'property')).all()
    ).toEqual([]);
  });

  it('writes a described formula again when a property of the object column it reads changes type', async () => {
    const leads = await table();
    const source = await service.create(db, mine, funding(leads.id));
    const [round, raised] = source.metadata.properties as Property[];
    const mock = vi.mocked(openaiApi.object).mockResolvedValue({
      code: `{{field:${source.id}}}?.Raised > 1 ? 'Large' : 'Small'`
    });

    await service.create(
      db,
      mine,
      formula(leads.id, {
        prompt: `Large when {{field:${source.id}}} raised over 1`,
        code: ''
      })
    );
    await service.update(db, mine, {
      id: source.id,
      metadata: { properties: [round, { ...raised, control: 'text' }] }
    });

    expect(mock).toHaveBeenCalledTimes(2);
  });

  it('shows a key of a json column in a column named, typed and changed as asked, refilled as it changes, and left as it is when the json column changes', async () => {
    const leads = await table();
    const [ada] = await add(leads, ['ada']);
    const lookup = await service.create(db, mine, {
      table: leads.id,
      name: 'Send HTTP request',
      type: 'action_http',
      control: 'json',
      metadata: { integration: id(30), path: '/people' }
    });

    await rows.write(db, lookup, [
      { item: ada, value: { 'data.company': 'Acme', total: '12' } }
    ]);

    const company = await service.create(db, mine, {
      table: leads.id,
      name: 'Company',
      type: 'property',
      control: 'text',
      metadata: { field: lookup.id, property: 'data.company' }
    });
    const total = await service.create(db, mine, {
      table: leads.id,
      name: 'total',
      type: 'property',
      control: 'number',
      metadata: { field: lookup.id, property: 'total' }
    });
    const known = await service.create(db, mine, {
      table: leads.id,
      name: 'Known',
      type: 'property',
      control: 'select',
      metadata: {
        field: lookup.id,
        property: 'data.company',
        options: ['Acme']
      }
    });

    expect(company).toMatchObject({
      name: 'Company',
      control: 'text',
      metadata: { field: lookup.id, property: 'data.company' }
    });
    expect(await values(company)).toEqual({ [ada]: 'Acme' });
    expect(await values(total)).toEqual({ [ada]: 12 });
    expect(await values(known)).toEqual({ [ada]: 'Acme' });

    await service.update(db, mine, {
      id: total.id,
      name: 'Total',
      control: 'text'
    });
    await service.update(db, mine, {
      id: company.id,
      metadata: { property: 'total' }
    });

    expect(readField(total.id)).toMatchObject({
      name: 'Total',
      control: 'text'
    });
    expect(await values(total)).toEqual({ [ada]: '12' });
    expect(await values(company)).toEqual({ [ada]: '12' });

    const entity = readField(known.id);

    await service.update(db, mine, {
      id: lookup.id,
      metadata: { integration: id(30), path: '/v2/people' }
    });

    expect(readField(known.id)).toEqual(entity);
  });
});
