import { and, eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/core/realtime', () => ({ publish: vi.fn() }));

import type { Connection } from '@/core/database';
import { values } from '@/core/fields/propagate';
import { publish } from '@/core/realtime';
import { cells } from '@/core/records/cells';
import { fields as fieldRecords } from '@/core/records/fields';
import { rows } from '@/core/records/rows';
import {
  addItems,
  cellStates,
  fieldValues,
  openDb,
  setCells
} from '@/core/testing/db';
import { cell } from '@/shared/entities/cell';
import type Field from '@/shared/entities/field';
import { table as tableEntity } from '@/shared/entities/table';
import type { Property } from '@/shared/fields/controls';

import service from './cells';
import fields, { type Create } from './fields';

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

const ai = (table: string, prompt: string, name = 'Fit'): Create => ({
  table,
  name,
  type: 'research',
  control: 'text',
  metadata: { prompt }
});

const manual = (table: string, name = 'Notes'): Create => ({
  table,
  name,
  type: 'static',
  control: 'text'
});

const value = (column: Field, item: string) =>
  rows.values(db, column, [item])[0]?.value ?? null;

const settle = (column: Field, result: string) => {
  const list = cells.batch(db, column.tableId, column.id, 100);
  const ids = list.map(({ id }) => id);

  cells.reserve(db, ids);
  cells.start(db, ids);
  cells.end(
    db,
    column,
    list.map(({ id, itemId }) => ({
      id,
      item: itemId,
      result: {
        state: 'done',
        value: result,
        metadata: { reasoning: 'r' },
        hash: result
      }
    }))
  );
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

describe('cells', () => {
  it('writes a manual value, and marks what reads it stale only when it changed', async () => {
    const leads = createTable();
    const [ada, bob] = addItems(db, leads.id, 2);
    const notes = await fields.create(db, scope, manual(leads.id));
    const fit = await fields.create(
      db,
      scope,
      ai(leads.id, `{{field:${notes.id}}}`)
    );

    service.update(db, scope, {
      id: notes.id,
      table: leads.id,
      cells: [{ item: ada, value: 'Warm' }]
    });
    cells.queue(db, leads.id, [fit.id]);
    settle(fit, 'Yes');

    vi.mocked(publish).mockClear();
    service.update(db, scope, {
      id: notes.id,
      table: leads.id,
      cells: [{ item: ada, value: 'Warm' }]
    });
    expect(cellStates(db, fit)).toEqual({ [ada]: 'done', [bob]: 'done' });
    expect(publish).not.toHaveBeenCalled();

    service.update(db, scope, {
      id: notes.id,
      table: leads.id,
      cells: [{ item: ada, value: 'Cold' }]
    });
    expect(cellStates(db, fit)).toEqual({ [ada]: 'stale', [bob]: 'done' });
    expect(publish).toHaveBeenCalledWith('w1', 'cell', {
      cells: [
        {
          item: expect.any(String),
          field: notes.id,
          state: 'done',
          value: 'Cold',
          error: null
        },
        { item: expect.any(String), field: fit.id, state: 'stale' }
      ]
    });

    service.update(db, scope, {
      id: fit.id,
      table: leads.id,
      cells: [{ item: ada, value: 'No' }]
    });
    expect(
      db
        .select()
        .from(cell)
        .where(and(eq(cell.fieldId, fit.id), eq(cell.itemId, ada)))
        .get()
    ).toMatchObject({ state: 'done', metadata: null, hash: null });
    expect(value(fit, ada)).toBe('No');
  });

  it('takes a value typed over a property, leaving the object it shows', async () => {
    const leads = createTable();
    const [ada] = addItems(db, leads.id, 1);
    const funding = await fields.create(db, scope, {
      table: leads.id,
      name: 'Funding',
      type: 'research',
      control: 'object',
      metadata: {
        prompt: 'Funding of the company',
        properties: [{ name: 'Round', control: 'text' }]
      }
    });
    const [round] = funding.metadata.properties as Property[];
    const stage = await fields.create(db, scope, {
      table: leads.id,
      name: 'Round',
      type: 'property',
      control: 'text',
      metadata: { field: funding.id, property: round.id }
    });

    setCells(db, leads, [ada], { [funding.id]: { [round.id]: 'Series A' } });
    service.update(db, scope, {
      id: stage.id,
      table: leads.id,
      cells: [{ item: ada, value: 'Seed' }]
    });

    expect(value(funding, ada)).toEqual({ [round.id]: 'Series A' });
    expect(value(stage, ada)).toBe('Seed');
  });

  it("takes only values of the column's type, writing the rest", async () => {
    const leads = createTable();
    const [ada, bob] = addItems(db, leads.id, 2);
    const count = await fields.create(db, scope, {
      ...manual(leads.id),
      control: 'number'
    });

    vi.mocked(publish).mockClear();

    expect(
      service.update(db, scope, {
        id: count.id,
        table: leads.id,
        cells: [
          { item: ada, value: 'many' },
          { item: bob, value: '12' }
        ]
      })
    ).toEqual({
      failures: [{ item: ada, error: 'Not a value for number column' }]
    });
    expect(cellStates(db, count)).toEqual({ [bob]: 'done' });
    expect(value(count, bob)).toBe(12);
    expect(publish).toHaveBeenCalledTimes(1);
  });
});

describe('propagate', () => {
  it('works out what follows from each cell from its own value', async () => {
    const leads = createTable();
    const [ada, bob] = addItems(db, leads.id, 2);
    const funding = await fields.create(db, scope, {
      table: leads.id,
      name: 'Funding',
      type: 'research',
      control: 'object',
      metadata: {
        prompt: 'Funding of the company',
        properties: [{ name: 'Round', control: 'text' }]
      }
    });
    const [round] = funding.metadata.properties as Property[];
    const stage = await fields.create(db, scope, {
      table: leads.id,
      name: 'Round',
      type: 'property',
      control: 'text',
      metadata: { field: funding.id, property: round.id }
    });

    const patches = values.propagate(
      db,
      fieldRecords.columns(db, leads.id),
      funding.id,
      [
        { item: ada, value: { [round.id]: 'Seed' } },
        { item: bob, value: { [round.id]: 'Series A' } }
      ]
    );

    expect(patches).toHaveLength(2);
    expect(patches).toEqual(
      expect.arrayContaining([
        {
          item: ada,
          field: stage.id,
          value: 'Seed',
          state: 'done',
          error: null
        },
        {
          item: bob,
          field: stage.id,
          value: 'Series A',
          state: 'done',
          error: null
        }
      ])
    );
    expect(fieldValues(db, stage)).toEqual({
      [ada]: 'Seed',
      [bob]: 'Series A'
    });
  });
});
