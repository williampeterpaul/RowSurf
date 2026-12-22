import { eq, sql } from 'drizzle-orm';

import { sqlList, type Database } from '@/core/database';
import { states } from '@/shared/cells';
import type { Value } from '@/shared/entities/cell';
import { parseTimestamp } from '@/shared/entities/columns';
import type Field from '@/shared/entities/field';
import type Item from '@/shared/entities/item';
import {
  table as tableEntity,
  type default as Table
} from '@/shared/entities/table';
import type Workspace from '@/shared/entities/workspace';

import { parseCellValue, schema } from './schema';

/** A table's row of an item, with its values in the columns read. */
type Row = {
  id: number;
  item: Item['id'];
  createdAt: Date;
  updatedAt: Date;
  values: Record<Field['id'], Value>;
};

/** Values by item, then by field. */
export type Values = Record<Item['id'], Record<Field['id'], Value>>;

/** Puts items into a table, with their `values` in its columns; the ones it added. */
const add = (
  db: Database,
  workspace: Workspace['id'],
  table: Table['id'],
  items: Item['id'][],
  values: Values = {}
): Item['id'][] => {
  if (!items.length) return [];

  const fields = [...new Set(Object.values(values).flatMap(Object.keys))];
  const entries = JSON.stringify(
    Object.fromEntries(items.map((item) => [item, values[item] ?? {}]))
  );

  // Only the workspace's own items go into a table, and adding one already there changes nothing.
  // The `+` keeps SQLite on the items' ids: through the workspace, it reads every item there.
  return db
    .all<{ item: Item['id'] }>(
      sql`
      INSERT INTO ${sql.raw(`"${table}"`)} ("item"${sql.raw(
        fields.map((id) => `, "${id}"`).join('')
      )})
      SELECT i."id"${sql.raw(
        fields.map((id) => `, e."value" ->> '$."${id}"'`).join('')
      )}
      FROM json_each(${entries}) e
      CROSS JOIN "item" i
      WHERE i."id" = e."key" AND +i."workspaceId" = ${workspace}
      ORDER BY i."id"
      ON CONFLICT ("item") DO NOTHING
      RETURNING "item"`
    )
    .map(({ item }) => item);
};

/** Copies a table's rows, values and cells, but for those still to run, into one just made, whose fields are `ids`' values, each by the field it copies. */
const copy = (
  db: Database,
  origin: Table['id'],
  target: Table['id'],
  ids: Map<Field['id'], Field['id']>
): void => {
  const columns = (fields: Iterable<Field['id']>) =>
    sql.raw(
      ['id', 'item', 'createdAt', 'updatedAt', ...fields]
        .map((name) => `"${name}"`)
        .join(', ')
    );

  db.run(sql`
    INSERT INTO ${sql.raw(`"${target}"`)} (${columns(ids.values())})
    SELECT ${columns(ids.keys())} FROM ${sql.raw(`"${origin}"`)}`);

  for (const [from, to] of ids)
    db.run(sql`
      INSERT INTO "cell" ("id", "itemId", "fieldId", "state", "metadata", "error", "hash", "createdAt", "updatedAt")
      SELECT uuidv7(), "itemId", ${to}, "state", "metadata", "error", "hash", "createdAt", "updatedAt"
      FROM "cell"
      WHERE "fieldId" = ${from} AND "state" NOT IN (${sqlList(states.run)})`);
};

/** Deletes the items' rows and cells from a table, then the items no table holds. */
const purge = (
  db: Database,
  workspace: Workspace['id'],
  table: Table['id'],
  items: Item['id'][]
): void => {
  if (!items.length) return;

  const ids = sqlList(items);

  db.transaction((tx) => {
    tx.run(sql`DELETE FROM ${sql.raw(`"${table}"`)} WHERE "item" IN (${ids})`);
    tx.run(sql`
      DELETE FROM "cell" WHERE "itemId" IN (${ids})
        AND "fieldId" IN (SELECT "id" FROM "field" WHERE "tableId" = ${table})`);
    clean(tx, workspace);
  });
};

/** Deletes the workspace's items that no table holds. */
const clean = (db: Database, workspace: Workspace['id']): void => {
  const entities = db
    .select({ id: tableEntity.id })
    .from(tableEntity)
    .where(eq(tableEntity.workspaceId, workspace))
    .all();

  db.run(
    sql`DELETE FROM "item" WHERE "workspaceId" = ${workspace}${sql.raw(
      entities
        .map(
          ({ id }) =>
            ` AND NOT EXISTS (SELECT 1 FROM "${id}" r WHERE r."item" = "item"."id")`
        )
        .join('')
    )}`
  );
};

/** The items of the table's rows `ids`, in their order, leaving out rows no longer there. */
const items = (
  db: Database,
  table: Table['id'],
  ids: number[]
): Item['id'][] => {
  if (!ids.length) return [];

  const records = db.all<{ id: number; item: Item['id'] }>(sql`
    SELECT "id", "item" FROM ${sql.raw(`"${table}"`)}
    WHERE "id" IN (${sqlList(ids)})`);
  const lookup = new Map(records.map(({ id, item }) => [id, item]));

  return ids.flatMap((id) => lookup.get(id) ?? []);
};

/** The table's rows of `items`, in no order, each with its values in `fields`. */
const read = (
  db: Database,
  table: Table['id'],
  fields: Field[],
  items: Item['id'][]
): Row[] => {
  if (!items.length) return [];

  const records = db.all<Record<string, unknown>>(sql`
    SELECT "id", "item", "createdAt", "updatedAt"${sql.raw(
      fields.map((field) => `, "${field.id}"`).join('')
    )}
    FROM ${sql.raw(`"${table}"`)}
    WHERE "item" IN (${sqlList(items)})`);

  return records.map((row) => ({
    id: row.id as number,
    item: row.item as Item['id'],
    createdAt: parseTimestamp(row.createdAt as string),
    updatedAt: parseTimestamp(row.updatedAt as string),
    values: Object.fromEntries(
      fields.map((field) => [field.id, parseCellValue(field, row[field.id])])
    )
  }));
};

/** The field's value on every row or only `items`', whether or not a table holds them now. */
const values = (
  db: Database,
  field: Pick<Field, 'id' | 'tableId' | 'control'>,
  items?: Item['id'][]
): Array<{ item: Item['id']; value: Value }> => {
  if (items?.length === 0) return [];

  const records = db.all<{ item: Item['id']; value: unknown }>(sql`
    SELECT "item", ${sql.raw(`"${field.id}"`)} AS "value"
    FROM ${sql.raw(`"${field.tableId}"`)}${
    items ? sql` WHERE "item" IN (${sqlList(items)})` : sql``
  }`);

  return records.map(({ item, value }) => ({
    item,
    value: parseCellValue(field, value)
  }));
};

/** Sets the field's values, each item its own; the items whose value changed. */
const write = (
  db: Database,
  field: Pick<Field, 'id' | 'tableId'>,
  entries: Array<{ item: Item['id']; value: Value }>
): Item['id'][] => {
  if (!entries.length) return [];

  const payload = JSON.stringify(
    Object.fromEntries(entries.map(({ item, value }) => [item, value]))
  );
  const records = db.all<{ item: Item['id'] }>(sql`
    UPDATE ${sql.raw(`"${field.tableId}"`)} SET ${sql.raw(
    `"${field.id}"`
  )} = e."value"
    FROM json_each(${payload}) e
    WHERE ${sql.raw(`"${field.tableId}"`)}."item" = e."key"
      AND ${sql.raw(schema.column(field))} IS NOT e."value"
    RETURNING ${sql.raw(`"${field.tableId}"`)}."item" AS "item"`);

  return records.map(({ item }) => item);
};

export const rows = {
  ...schema,
  date: parseTimestamp,
  add,
  copy,
  purge,
  clean,
  items,
  read,
  values,
  write
};
