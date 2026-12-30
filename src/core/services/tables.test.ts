import { eq, sql } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/core/realtime', () => ({ publish: vi.fn() }));
vi.mock('@/core/engine', () => ({ engine: { cancel: vi.fn() } }));
vi.mock('@/core/ai/openai/api', () => ({ openaiApi: { object: vi.fn() } }));

import { openaiApi } from '@/core/ai/openai/api';
import type { Connection } from '@/core/database';
import { engine } from '@/core/engine';
import { cells } from '@/core/records/cells';
import { fields } from '@/core/records/fields';
import { rows } from '@/core/records/rows';
import {
  addItems,
  cellStates,
  fieldValues,
  openDb,
  setCells
} from '@/core/testing/db';
import { field as fieldEntity } from '@/shared/entities/field';
import { item as itemTable } from '@/shared/entities/item';
import { table as tableEntity } from '@/shared/entities/table';
import { id } from '@/shared/testing/id';

import fieldsService from './fields';
import rowsService from './rows';
import service from './tables';

let db: Connection;

const scope = { workspace: 'w1' };
const scopeOther = { workspace: 'w2' };

const setup = () => {
  const leads = service.create(db, scope, { name: 'Sales' });
  const ada = db
    .insert(itemTable)
    .values({ workspaceId: 'w1' })
    .returning()
    .get();

  return { leads, ada };
};

beforeEach(() => {
  db = openDb([
    { id: 'w1', name: 'RowSurf' },
    { id: 'w2', name: 'Other' }
  ]);
});

afterEach(() => {
  db.$client.close();
});

describe('tables', () => {
  it("lists the workspace's tables", () => {
    setup();

    service.create(db, scope, { name: 'Reads' });
    service.create(db, scopeOther, { name: 'Theirs' });

    const { data } = service.list(db, scope);

    expect(data.map(({ name }) => name).sort()).toEqual(['Reads', 'Sales']);
  });

  it('gives no table for an id that is not one', () => {
    setup();

    expect(() => service.get(db, 'none', scope)).toThrow();
  });

  it('makes a table, with a default name', () => {
    expect(service.create(db, scope, {}).name).toBe('Untitled table');
  });

  it('starts a table with a Name column', () => {
    const { id } = service.create(db, scope, {});

    expect(
      db.select().from(fieldEntity).where(eq(fieldEntity.tableId, id)).all()
    ).toEqual([
      expect.objectContaining({
        name: 'Name',
        type: 'static',
        control: 'text'
      })
    ]);
  });

  it('renames a table', () => {
    const { leads } = setup();

    service.update(db, scope, { id: leads.id, name: 'Leads' });

    expect(service.get(db, leads.id, scope).name).toBe('Leads');
  });

  it('duplicates a table with its columns, rows and values, reading its own columns, and runs nothing', async () => {
    const leads = service.create(db, scope, { name: 'Sales' });
    const [ada, bob] = addItems(db, leads.id, 2);
    const [name] = fields.columns(db, leads.id);
    const mock = vi
      .mocked(openaiApi.object)
      .mockResolvedValue({ code: `{{field:${name.id}}} === 'Ada'` });
    const fit = await fieldsService.create(db, scope, {
      table: leads.id,
      name: 'Fit',
      type: 'research',
      control: 'text',
      metadata: { prompt: `Is {{field:${name.id}}} a fit?` },
      condition: { prompt: `{{field:${name.id}}} is Ada`, code: '' }
    });

    service.update(db, scope, { id: leads.id, auto: [fit.id] });
    setCells(db, leads, [ada], { [fit.id]: 'Yes' });
    cells.queue(db, leads.id, [fit.id], { items: [bob] });

    const copy = service.duplicate(db, leads.id, scope);
    const [nameCopy, fitCopy] = fields.columns(db, copy.id);

    expect(copy).toMatchObject({ name: 'Sales copy', auto: [fitCopy.id] });
    expect(fitCopy).toMatchObject({
      metadata: { prompt: `Is {{field:${nameCopy.id}}} a fit?` },
      condition: { code: `{{field:${nameCopy.id}}} === 'Ada'` }
    });
    expect(fieldValues(db, fitCopy)).toEqual({ [ada]: 'Yes', [bob]: null });
    expect(cellStates(db, fitCopy)).toEqual({ [ada]: 'done' });

    // Its code was written for these descriptions, so saving it asks for none.
    await fieldsService.update(db, scope, { id: fitCopy.id, name: 'Match' });
    expect(mock).toHaveBeenCalledTimes(1);
  });

  it("makes tables of an object and a json column, each object on its row and with every row's keys", () => {
    const { leads } = setup();
    const [ada, bob] = addItems(db, leads.id, 3);
    const base = { workspaceId: 'w1', tableId: leads.id };
    const options = ['Seed', 'Series A'];
    const [funding, response] = db
      .insert(fieldEntity)
      .values([
        {
          ...base,
          name: 'Funding',
          type: 'research',
          control: 'object',
          metadata: {
            properties: [
              { id: id(1), name: 'Round', control: 'select', options },
              { id: id(2), name: 'Raised', control: 'number' }
            ]
          }
        },
        { ...base, name: 'Response', type: 'action_http', control: 'json' }
      ])
      .returning()
      .all();

    rows.sync(db, leads.id);
    setCells(db, leads, [ada], {
      [funding.id]: { [id(1)]: 'Seed', [id(2)]: 2 },
      [response.id]: { city: 'Rome', size: 10 }
    });
    setCells(db, leads, [bob], {
      [funding.id]: { [id(1)]: null, [id(2)]: 5 },
      [response.id]: { size: null, site: 'bob.co' }
    });

    const read = (column: string) =>
      fields
        .columns(db, service.extract(db, column, scope).id)
        .map((entry) => [entry.name, entry.metadata, fieldValues(db, entry)]);

    expect(read(funding.id)).toEqual([
      ['Round', { options }, { [ada]: 'Seed', [bob]: null }],
      ['Raised', {}, { [ada]: 2, [bob]: 5 }]
    ]);
    expect(read(response.id)).toEqual([
      ['city', {}, { [ada]: 'Rome', [bob]: null }],
      ['size', {}, { [ada]: 10, [bob]: null }],
      ['site', {}, { [ada]: null, [bob]: 'bob.co' }]
    ]);
  });

  it("touches nothing of another workspace's", () => {
    const { leads, ada } = setup();

    expect(() => service.get(db, leads.id, scopeOther)).toThrow('not found');
    expect(() =>
      rowsService.link(db, scopeOther, {
        id: leads.id,
        origin: leads.id,
        items: [ada.id]
      })
    ).toThrow('not found');
    expect(() => service.remove(db, leads.id, scopeOther)).toThrow('not found');
  });

  it('removes a table, what it held, and the items no other table holds', () => {
    const { leads, ada } = setup();

    rows.add(db, 'w1', leads.id, [ada.id]);
    service.remove(db, leads.id, scope);

    expect(engine.cancel).toHaveBeenCalledWith([`fields-${leads.id}`]);

    expect(
      db.select().from(tableEntity).where(eq(tableEntity.id, leads.id)).get()
    ).toBeUndefined();
    expect(
      db.all(
        sql`SELECT "name" FROM "sqlite_master" WHERE "tbl_name" LIKE ${`${leads.id}%`}`
      )
    ).toEqual([]);
    expect(db.select().from(itemTable).all()).toHaveLength(0);
  });
});
