import { sql } from 'drizzle-orm';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';

import { open, type Connection } from '@/core/database';
import { item as itemTable } from '@/shared/entities/item';
import { table as tableEntity } from '@/shared/entities/table';
import { workspace as workspaceTable } from '@/shared/entities/workspace';

import { rows } from './rows';

/** Against a real driver, since adding is SQL the database runs. */
let db: Connection;

const table = () => {
  const entity = db
    .insert(tableEntity)
    .values({ workspaceId: 'w1' })
    .returning()
    .get();

  rows.sync(db, entity.id);

  return entity;
};

/** An item the given workspace has. */
const item = (workspace = 'w1') =>
  db.insert(itemTable).values({ workspaceId: workspace }).returning().get();

/** Which items a table holds, by id. */
const holds = (id: string) =>
  db
    .all<{ item: string }>(sql.raw(`SELECT "item" FROM "${id}"`))
    .map(({ item }) => item)
    .sort();

beforeEach(() => {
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

describe('add', () => {
  it("puts the workspace's items in a table, each once", () => {
    const leads = table();
    const ada = item();
    const bob = item();

    expect(rows.add(db, 'w1', leads.id, [ada.id])).toEqual([ada.id]);
    expect(rows.add(db, 'w1', leads.id, [ada.id, bob.id])).toEqual([bob.id]);

    expect(holds(leads.id)).toEqual([ada.id, bob.id]);
  });

  it("adds nothing of another workspace's", () => {
    const leads = table();
    const ada = item('w2');

    rows.add(db, 'w1', leads.id, [ada.id]);

    expect(holds(leads.id)).toEqual([]);
  });

  it('asks nothing of no items', () => {
    const leads = table();

    expect(rows.add(db, 'w1', leads.id, [])).toEqual([]);
  });
});

describe('purge', () => {
  it('takes items out of the table given, and leaves them in the workspace and its other tables', () => {
    const one = table();
    const two = table();
    const ada = item();
    const bob = item();

    rows.add(db, 'w1', one.id, [ada.id, bob.id]);
    rows.add(db, 'w1', two.id, [ada.id]);
    rows.purge(db, 'w1', one.id, [ada.id]);

    expect(holds(one.id)).toEqual([bob.id]);
    expect(holds(two.id)).toEqual([ada.id]);
    expect(db.select().from(itemTable).all()).toHaveLength(2);
  });

  it('deletes an item no table holds any more', () => {
    const leads = table();
    const ada = item();

    rows.add(db, 'w1', leads.id, [ada.id]);
    rows.purge(db, 'w1', leads.id, [ada.id]);

    expect(holds(leads.id)).toEqual([]);
    expect(db.select().from(itemTable).all()).toEqual([]);
  });
});
