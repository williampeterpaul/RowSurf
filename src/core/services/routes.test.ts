import { eq, sql } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/core/records/jobs', async (original) => {
  const mod = await original<typeof import('@/core/records/jobs')>();
  return {
    ...mod,
    jobs: {
      ...mod.jobs,
      ensure: vi.fn(() => ({ job: { id: id(1) }, created: false }))
    }
  };
});

vi.mock('@/core/engine', () => ({ engine: { schedule: vi.fn() } }));

vi.mock('@/core/realtime', () => ({ publish: vi.fn() }));

import type { Connection } from '@/core/database';
import { cells } from '@/core/records/cells';
import { jobs } from '@/core/records/jobs';
import { rows } from '@/core/records/rows';
import { routes } from '@/core/routes';
import { cellStates, fieldValues, openDb, setCells } from '@/core/testing/db';
import { cell } from '@/shared/entities/cell';
import { timestamp } from '@/shared/entities/columns';
import type Field from '@/shared/entities/field';
import { item as itemTable } from '@/shared/entities/item';
import { route as routeTable } from '@/shared/entities/route';
import { table as tableEntity } from '@/shared/entities/table';
import { view as viewTable } from '@/shared/entities/view';
import { rulesQuery } from '@/shared/query/rules';
import { columns } from '@/shared/registries/filters/columns';
import { id } from '@/shared/testing/id';

import cellsService from './cells';
import fields from './fields';
import service from './routes';
import rowsService from './rows';
import tablesService from './tables';
import views from './views';

let db: Connection;

const scope = { workspace: 'w1' };

const createTable = (workspace = 'w1') => {
  const entity = db
    .insert(tableEntity)
    .values({ name: 'Leads', workspaceId: workspace })
    .returning()
    .get();

  rows.sync(db, entity.id);

  return entity;
};

const createItems = (names: string[]) =>
  db
    .insert(itemTable)
    .values(names.map(() => ({ workspaceId: 'w1' })))
    .returning()
    .all()
    .map(({ id }) => id);

const holds = (tableId: string) =>
  db
    .all<{ item: string }>(
      sql.raw(`SELECT "item" FROM "${tableId}" ORDER BY "item"`)
    )
    .map(({ item }) => item);

const date = (tableId: string, createdAt: Date) =>
  db.run(
    sql`UPDATE ${sql.raw(`"${tableId}"`)} SET "createdAt" = ${timestamp(
      createdAt
    )}`
  );

const createAuto = async (table: string) => {
  const field = await fields.create(db, scope, {
    table,
    name: 'Fit',
    type: 'research',
    control: 'text',
    metadata: { prompt: 'Does it fit?' }
  });

  tablesService.update(db, scope, { id: table, auto: [field.id] });

  return field;
};

const flag = (table: string) =>
  fields.create(db, scope, {
    table,
    name: 'Hot',
    type: 'static',
    control: 'boolean'
  });

const ruleFlag = (column: Pick<Field, 'id'>) => ({
  rules: rulesQuery.write({
    operator: 'and',
    rules: [
      { member: columns.path(column.id), operator: 'exact', target: ['true'] }
    ]
  })
});

const createRoute = (
  origin: string,
  destinations: string[],
  filters: Record<string, string> = {}
) => {
  const view = views.create(db, scope, {
    table: origin,
    name: 'Push',
    filters
  });

  for (const destination of destinations)
    service.create(db, scope, { id: view.id, destination });

  return view;
};

beforeEach(() => {
  vi.clearAllMocks();
  db = openDb([
    { id: 'w1', name: 'RowSurf' },
    { id: 'w2', name: 'Other' }
  ]);
});

afterEach(() => {
  db.$client.close();
});

describe('push', () => {
  it("sends only the rows whose finished cells match, and starts the destination's auto columns", async () => {
    const leads = createTable();
    const hot = createTable();
    const [ada, bob, cat] = createItems(['ada', 'bob', 'cat']);
    const column = await flag(leads.id);
    const fit = await createAuto(hot.id);

    createRoute(leads.id, [hot.id], ruleFlag(column));
    rows.add(db, 'w1', leads.id, [ada, bob, cat]);
    cells.write(db, column, [
      { item: ada, value: true },
      { item: bob, value: false }
    ]);

    routes.push(db, leads.id, [ada, bob, cat]);

    expect(holds(hot.id)).toEqual([ada]);
    expect(cellStates(db, fit)).toEqual({ [ada]: 'queued' });
    expect(jobs.ensure).toHaveBeenCalledTimes(1);
  });

  it('sends someone on as soon as a value typed into a column it filters by matches', async () => {
    const leads = createTable();
    const hot = createTable();
    const [ada, bob] = createItems(['ada', 'bob']);
    const column = await flag(leads.id);

    rows.add(db, 'w1', leads.id, [ada, bob]);
    createRoute(leads.id, [hot.id], ruleFlag(column));

    cellsService.update(db, scope, {
      id: column.id,
      table: leads.id,
      cells: [{ item: bob, value: false }]
    });
    expect(holds(hot.id)).toEqual([]);

    cellsService.update(db, scope, {
      id: column.id,
      table: leads.id,
      cells: [{ item: ada, value: true }]
    });
    expect(holds(hot.id)).toEqual([ada]);
  });

  it('holds a row back while columns run on it, and sends it on its own once they settle', async () => {
    const leads = createTable();
    const next = createTable();
    const [ada, bob] = createItems(['ada', 'bob']);
    const fit = await createAuto(leads.id);

    createRoute(leads.id, [next.id]);
    routes.add(db, scope, leads.id, [ada, bob]);

    expect(cellStates(db, fit)).toEqual({ [ada]: 'queued', [bob]: 'queued' });
    expect(holds(next.id)).toEqual([]);

    routes.push(db, leads.id, [ada]);

    expect(holds(next.id)).toEqual([ada]);
  });

  it('passes over a route whose saved filters it cannot read, and still sends the others', () => {
    const leads = createTable();
    const lost = createTable();
    const next = createTable();
    const [ada] = createItems(['ada']);
    const unreadable = db
      .insert(viewTable)
      .values({
        name: 'Lost',
        filters: { rules: 'country=GB' },
        tableId: leads.id,
        workspaceId: 'w1'
      })
      .returning()
      .get();

    db.insert(routeTable)
      .values({
        viewId: unreadable.id,
        destinationId: lost.id,
        createdAt: new Date('2000-01-01')
      })
      .run();
    createRoute(leads.id, [next.id]);
    routes.add(db, scope, leads.id, [ada]);

    expect(holds(lost.id)).toEqual([]);
    expect(holds(next.id)).toEqual([ada]);
  });

  it('sends on at once a row added with nothing to run on it', () => {
    const leads = createTable();
    const next = createTable();
    const [ada] = createItems(['ada']);

    createRoute(leads.id, [next.id]);
    routes.add(db, scope, leads.id, [ada]);

    expect(holds(next.id)).toEqual([ada]);
  });

  it('leaves who a table held before the route was made, and sends who arrives after', () => {
    const leads = createTable();
    const next = createTable();
    const [ada, bob] = createItems(['ada', 'bob']);

    rows.add(db, 'w1', leads.id, [ada]);
    date(leads.id, new Date(Date.now() - 3600_000));
    createRoute(leads.id, [next.id]);
    routes.push(db, leads.id, [ada]);

    expect(holds(next.id)).toEqual([]);

    routes.add(db, scope, leads.id, [bob]);

    expect(holds(next.id)).toEqual([bob]);
  });

  it("leaves who arrived before its view's filters were applied, and sends who arrives after", () => {
    const leads = createTable();
    const next = createTable();
    const [ada, bob] = createItems(['ada', 'bob']);
    const view = createRoute(leads.id, [next.id]);
    const [entry] = db.select().from(routeTable).all();

    db.update(routeTable)
      .set({ createdAt: new Date(Date.now() - 7200_000) })
      .where(eq(routeTable.id, entry.id))
      .run();
    rows.add(db, 'w1', leads.id, [ada]);
    date(leads.id, new Date(Date.now() - 3600_000));
    views.update(db, scope, { id: view.id, filters: {} });
    routes.push(db, leads.id, [ada]);

    expect(holds(next.id)).toEqual([]);

    routes.add(db, scope, leads.id, [bob]);

    expect(holds(next.id)).toEqual([bob]);
  });

  it('leaves who matched before the route was made, and sends who comes to match after', async () => {
    const leads = createTable();
    const next = createTable();
    const [ada, bob] = createItems(['ada', 'bob']);
    const column = await flag(leads.id);

    rows.add(db, 'w1', leads.id, [ada, bob]);
    cells.write(db, column, [
      { item: ada, value: true },
      { item: bob, value: false }
    ]);
    const before = new Date(Date.now() - 3600_000);
    date(leads.id, before);
    db.update(cell)
      .set({ updatedAt: before })
      .where(eq(cell.fieldId, column.id))
      .run();
    createRoute(leads.id, [next.id], ruleFlag(column));
    routes.push(db, leads.id, [ada, bob]);

    expect(holds(next.id)).toEqual([]);

    cells.write(db, column, [{ item: bob, value: true }]);
    routes.push(db, leads.id, [bob]);

    expect(holds(next.id)).toEqual([bob]);
  });

  it('carries rows down a chain, and stops a cycle after one bounce', () => {
    const one = createTable();
    const two = createTable();
    const three = createTable();
    const [ada] = createItems(['ada']);

    createRoute(one.id, [two.id]);
    createRoute(two.id, [three.id]);
    createRoute(three.id, [one.id]);
    routes.add(db, scope, one.id, [ada]);

    expect(holds(two.id)).toEqual([ada]);
    expect(holds(three.id)).toEqual([ada]);
    expect(holds(one.id)).toEqual([ada]);
  });

  it('pushes into each of its destinations', () => {
    const leads = createTable();
    const hot = createTable();
    const next = createTable();
    const [ada] = createItems(['ada']);

    createRoute(leads.id, [hot.id, next.id]);
    routes.add(db, scope, leads.id, [ada]);

    expect(holds(hot.id)).toEqual([ada]);
    expect(holds(next.id)).toEqual([ada]);
  });

  it("pushes in its views' order, so a later view of rows outside a table skips who an earlier one put in it", () => {
    const leads = createTable();
    const hot = createTable();
    const other = createTable();
    const [ada, bob] = createItems(['ada', 'bob']);

    createRoute(leads.id, [hot.id]);
    const viewOther = createRoute(leads.id, [other.id], {
      rules: `tables:not_exact:${hot.id}`
    });
    rows.add(db, 'w1', leads.id, [ada]);
    routes.push(db, leads.id, [ada]);

    expect(holds(hot.id)).toEqual([ada]);
    expect(holds(other.id)).toEqual([]);

    views.update(db, scope, { id: viewOther.id, move: 0 });
    rows.add(db, 'w1', leads.id, [bob]);
    routes.push(db, leads.id, [bob]);

    expect(holds(other.id)).toEqual([bob]);
    expect(holds(hot.id)).toEqual([ada, bob].sort());
  });

  it('matches only by the params that pick rows, whatever else the view keeps', () => {
    const leads = createTable();
    const next = createTable();
    const [ada, bob] = createItems(['ada', 'bob']);

    createRoute(leads.id, [next.id], {
      sort: 'date-asc',
      take: '1',
      skip: '1'
    });
    rows.add(db, 'w1', leads.id, [ada, bob]);
    routes.push(db, leads.id, [ada, bob]);

    expect(holds(next.id)).toEqual([ada, bob].sort());
  });
});

describe('link', () => {
  it('fills columns of the same name with what they can hold of the values, and leaves the origin as it was', async () => {
    const leads = createTable();
    const hot = createTable();
    const [ada] = createItems(['ada']);
    const manual = (table: string, name: string, control: 'text' | 'number') =>
      fields.create(db, scope, { table, name, type: 'static', control });
    const company = await manual(leads.id, 'Company', 'text');
    const size = await manual(leads.id, 'Size', 'text');
    const companyHot = await manual(hot.id, 'company', 'text');
    const sizeHot = await manual(hot.id, 'Size', 'number');

    rows.add(db, 'w1', leads.id, [ada]);
    setCells(db, leads, [ada], {
      [company.id]: 'Acme',
      [size.id]: '1,200'
    });
    rowsService.link(db, scope, {
      id: hot.id,
      origin: leads.id,
      items: [ada]
    });

    expect(fieldValues(db, companyHot)).toEqual({ [ada]: 'Acme' });
    expect(fieldValues(db, sizeHot)).toEqual({ [ada]: 1200 });
    expect(fieldValues(db, size)).toEqual({ [ada]: '1,200' });
  });

  it('counts a value a route brings as its run, so auto columns run only on the rows without one', async () => {
    const leads = createTable();
    const hot = createTable();
    const [ada, bob] = createItems(['ada', 'bob']);
    const fit = await createAuto(leads.id);
    const fitHot = await createAuto(hot.id);

    createRoute(leads.id, [hot.id]);
    rows.add(db, 'w1', leads.id, [ada, bob]);
    setCells(db, leads, [ada], { [fit.id]: 'Yes' });
    routes.push(db, leads.id, [ada, bob]);

    expect(fieldValues(db, fitHot)).toEqual({ [ada]: 'Yes', [bob]: null });
    expect(cellStates(db, fitHot)).toEqual({ [ada]: 'done', [bob]: 'queued' });
  });

  it('never takes an action as done because the origin did it', async () => {
    const leads = createTable();
    const hot = createTable();
    const [ada] = createItems(['ada']);
    const send = (table: string) =>
      fields.create(db, scope, {
        table,
        name: 'Send',
        type: 'action_webhook',
        control: 'boolean',
        metadata: {
          endpoint: 'https://example.com',
          content: [{ key: 'name', value: 'Ada' }]
        }
      });
    const sent = await send(leads.id);
    const sentHot = await send(hot.id);

    rows.add(db, 'w1', leads.id, [ada]);
    setCells(db, leads, [ada], { [sent.id]: true });
    rowsService.link(db, scope, {
      id: hot.id,
      origin: leads.id,
      items: [ada]
    });

    expect(fieldValues(db, sentHot)).toEqual({ [ada]: null });
    expect(cellStates(db, sentHot)).toEqual({});
  });

  it('leaves the values of a row the table holds already', async () => {
    const leads = createTable();
    const hot = createTable();
    const [ada] = createItems(['ada']);
    const fit = await createAuto(leads.id);
    const fitHot = await createAuto(hot.id);

    rows.add(db, 'w1', leads.id, [ada]);
    rows.add(db, 'w1', hot.id, [ada]);
    setCells(db, leads, [ada], { [fit.id]: 'Yes' });
    rowsService.link(db, scope, {
      id: hot.id,
      origin: leads.id,
      items: [ada]
    });

    expect(fieldValues(db, fitHot)).toEqual({ [ada]: null });
    expect(cellStates(db, fitHot)).toEqual({});
  });
});

describe('create', () => {
  it("refuses another workspace's table, and the view's own table", () => {
    const leads = createTable();
    const theirs = createTable('w2');
    const view = createRoute(leads.id, []);

    expect(() =>
      service.create(db, scope, { id: view.id, destination: theirs.id })
    ).toThrow('not found');
    expect(() =>
      service.create(db, scope, { id: view.id, destination: leads.id })
    ).toThrow('cannot push into its own table');
  });

  it('adds a table it already pushes into only once', () => {
    const leads = createTable();
    const next = createTable();
    const view = createRoute(leads.id, [next.id]);

    service.create(db, scope, { id: view.id, destination: next.id });

    expect(db.select().from(routeTable).all()).toHaveLength(1);
  });
});

describe('remove', () => {
  it('stops pushing into the table, and leaves who it pushed', () => {
    const leads = createTable();
    const next = createTable();
    const [ada, bob] = createItems(['ada', 'bob']);
    const view = createRoute(leads.id, [next.id]);

    routes.add(db, scope, leads.id, [ada]);
    service.remove(db, scope, { id: view.id, destination: next.id });
    routes.add(db, scope, leads.id, [bob]);

    expect(holds(next.id)).toEqual([ada]);
  });
});

describe('detach', () => {
  it('deletes the routes that filter by a column deleted, and only those', async () => {
    const leads = createTable();
    const next = createTable();
    const column = await flag(leads.id);

    createRoute(leads.id, [next.id], ruleFlag(column));
    const viewAll = createRoute(leads.id, [next.id]);

    fields.remove(db, column.id, scope);

    const entities = db.select().from(routeTable).all();

    expect(entities.map(({ viewId }) => viewId)).toEqual([viewAll.id]);
  });

  it('keeps a route whose saved filters it cannot read, rather than failing the delete', async () => {
    const leads = createTable();
    const next = createTable();
    const column = await flag(leads.id);
    const entity = db
      .insert(viewTable)
      .values({
        name: 'Lost',
        filters: { rules: 'country=GB' },
        tableId: leads.id,
        workspaceId: 'w1'
      })
      .returning()
      .get();
    const unreadable = db
      .insert(routeTable)
      .values({ viewId: entity.id, destinationId: next.id })
      .returning()
      .get();

    fields.remove(db, column.id, scope);

    const entities = db.select().from(routeTable).all();

    expect(entities.map(({ id }) => id)).toEqual([unreadable.id]);
  });

  it('asks nothing of columns no route reads', () => {
    expect(() => routes.detach(db, 'w1', [id(404)])).not.toThrow();
  });
});
