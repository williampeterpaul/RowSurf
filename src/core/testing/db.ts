import { eq } from 'drizzle-orm';

import { open, type Connection } from '@/core/database';
import { cells } from '@/core/records/cells';
import { rows } from '@/core/records/rows';
import { cell, type Value } from '@/shared/entities/cell';
import type Field from '@/shared/entities/field';
import { item as itemTable } from '@/shared/entities/item';
import type Table from '@/shared/entities/table';
import { workspace as workspaceTable } from '@/shared/entities/workspace';

export const openDb = (
  workspaces: { id: string; name: string }[] = [{ id: 'w1', name: 'RowSurf' }]
): Connection => {
  const db = open(':memory:');

  if (workspaces.length) db.insert(workspaceTable).values(workspaces).run();

  return db;
};

export const addItems = (
  db: Connection,
  tableId: Table['id'],
  count: number,
  workspace = 'w1'
): string[] => {
  const ids = db
    .insert(itemTable)
    .values(Array.from({ length: count }, () => ({ workspaceId: workspace })))
    .returning()
    .all()
    .map(({ id }) => id);

  rows.add(db, workspace, tableId, ids);

  return ids;
};

export const setCells = (
  db: Connection,
  table: Pick<Table, 'id'>,
  items: string[],
  values: Record<Field['id'], Value>
) => {
  for (const [id, value] of Object.entries(values))
    cells.write(
      db,
      { id, tableId: table.id },
      items.map((item) => ({ item, value }))
    );
};

export const fieldValues = (db: Connection, column: Field) =>
  Object.fromEntries(
    rows.values(db, column).map(({ item, value }) => [item, value])
  );

export const cellStates = (db: Connection, column: Field) =>
  Object.fromEntries(
    db
      .select({ itemId: cell.itemId, state: cell.state })
      .from(cell)
      .where(eq(cell.fieldId, column.id))
      .all()
      .map(({ itemId, state }) => [itemId, state])
  );
