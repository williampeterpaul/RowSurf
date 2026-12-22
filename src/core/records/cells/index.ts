import { and, inArray, sql } from 'drizzle-orm';

import { sqlList, type Database } from '@/core/database';
import { states } from '@/shared/cells';
import {
  cell,
  type default as Cell,
  type State,
  type Value
} from '@/shared/entities/cell';
import type Field from '@/shared/entities/field';
import type Item from '@/shared/entities/item';
import type { Row } from '@/shared/entities/row';
import type Table from '@/shared/entities/table';

import { fields as fieldRecords } from '../fields';
import { rows } from '../rows';
import { queueOps } from './queue';

export type { CacheEntry, CellEntry, Result } from './queue';

/** A cell as the grid shows it, with the value in its column. */
export type CellShallow = Omit<Cell, 'itemId' | 'fieldId'> & {
  item: Item['id'];
  field: Field['id'];
  value: Value;
};

export type Counts = Record<State | 'empty', number>;

/** Marks the field's cells on `items` done, as a value set by hand finishes them. */
const finish = (
  db: Database,
  fieldId: Field['id'],
  items: Item['id'][]
): void => {
  if (!items.length) return;

  db.run(sql`
    INSERT INTO "cell" ("id", "itemId", "fieldId", "state")
    SELECT uuidv7(), e."value", ${fieldId}, 'done' FROM json_each(${JSON.stringify(
    items
  )}) e WHERE TRUE
    ON CONFLICT ("itemId", "fieldId") DO UPDATE
      SET "state" = 'done', "error" = NULL, "hash" = NULL, "metadata" = NULL,
        "updatedAt" = CURRENT_TIMESTAMP`);
};

/** Sets values typed in, each item its own; the items whose value changed, whose cells it marks done. */
const write = (
  db: Database,
  target: Pick<Field, 'id' | 'tableId'>,
  entries: Array<Pick<CellShallow, 'item' | 'value'>>
): Item['id'][] => {
  const items = rows.write(db, target, entries);

  finish(db, target.id, items);

  return items;
};

/** Marks the fields' finished cells on `items` stale; the cells it marked. */
const cascade = (
  db: Database,
  fields: Field['id'][],
  items: Item['id'][]
): Pick<CellShallow, 'item' | 'field' | 'state'>[] => {
  if (!fields.length || !items.length) return [];

  return db.all<Pick<CellShallow, 'item' | 'field' | 'state'>>(sql`
    UPDATE "cell" SET "state" = 'stale', "updatedAt" = CURRENT_TIMESTAMP
    WHERE "fieldId" IN (${sqlList(fields)}) AND "state" IN (${sqlList(
    states.end
  )}) AND "itemId" IN (${sqlList(items)})
    RETURNING "itemId" AS "item", "fieldId" AS "field", "state"`);
};

/**
 * Marks the fields' finished cells stale on every row, sending none back: there can be a whole
 * column of them, which the window reads again instead.
 */
const invalidate = (db: Database, fields: Field['id'][]): void => {
  db.run(sql`
    UPDATE "cell" SET "state" = 'stale', "updatedAt" = CURRENT_TIMESTAMP
    WHERE "fieldId" IN (${sqlList(fields)}) AND "state" IN (${sqlList(
    states.end
  )})`);
};

const get = (
  db: Database,
  fields: Field['id'][],
  items: Item['id'][]
): Cell[] =>
  fields.length && items.length
    ? db
        .select()
        .from(cell)
        .where(and(inArray(cell.fieldId, fields), inArray(cell.itemId, items)))
        .all()
    : [];

/** The table's rows of `items`, in no order, each with its cells in `fields`, a value with no cell as done. */
const page = (
  db: Database,
  table: Table['id'],
  fields: Field[],
  items: Item['id'][]
): Row[] => {
  const entities = rows.read(db, table, fields, items);
  const entries =
    fields.length && items.length
      ? db.all<
          Pick<CellShallow, 'item' | 'field' | 'state' | 'error'> & {
            updatedAt: string;
          }
        >(sql`
          SELECT "itemId" AS "item", "fieldId" AS "field", "state", "error", "updatedAt"
          FROM "cell"
          WHERE "itemId" IN (${sqlList(items)}) AND "fieldId" IN (${sqlList(
          fields.map(({ id }) => id)
        )})`)
      : [];
  const lookup = Map.groupBy(entries, ({ item }) => item);

  return entities.map((row) => {
    const entriesRow = lookup.get(row.item) ?? [];
    const byField = new Map(entriesRow.map((entry) => [entry.field, entry]));

    return {
      id: row.id,
      item: { id: row.item },
      createdAt: row.createdAt,
      updatedAt: new Date(
        Math.max(
          row.updatedAt.getTime(),
          ...entriesRow.map(({ updatedAt }) => rows.date(updatedAt).getTime())
        )
      ),
      cells: fields.flatMap(({ id }) => {
        const entry = byField.get(id);
        const value = row.values[id];

        return entry || value != null
          ? [
              {
                field: id,
                state: entry?.state ?? 'done',
                value,
                error: entry?.error ?? null
              }
            ]
          : [];
      })
    };
  });
};

/** Counts the fields' rows by state, over every row of the table or only `items`. */
const counts = (
  db: Database,
  table: Table['id'],
  fields: Field['id'][],
  items?: Item['id'][]
): Map<Field['id'], Counts> => {
  const map = new Map<Field['id'], Counts>(
    fields.map((id) => [
      id,
      {
        queued: 0,
        reserved: 0,
        running: 0,
        done: 0,
        skipped: 0,
        error: 0,
        stale: 0,
        empty: 0
      }
    ])
  );

  if (!fields.length || items?.length === 0) return map;

  for (const column of fieldRecords.columns(db, table)) {
    const entry = map.get(column.id);

    if (!entry) continue;

    // Every row of the table, by the state of its cell, a value with no cell as done, and neither as none.
    const totals = db.all<{ state: State | null; count: number }>(sql`
      SELECT COALESCE(c."state", CASE WHEN ${sql.raw(
        rows.column(column)
      )} IS NOT NULL THEN 'done' END) AS "state",
        COUNT(*) AS "count"
      FROM ${sql.raw(`"${table}"`)}
      LEFT JOIN "cell" c ON c."itemId" = ${sql.raw(
        `"${table}"`
      )}."item" AND c."fieldId" = ${column.id}${
      items
        ? sql` WHERE ${sql.raw(`"${table}"`)}."item" IN (${sqlList(items)})`
        : sql``
    }
      GROUP BY 1`);

    for (const { state, count } of totals) entry[state ?? 'empty'] = count;
  }

  return map;
};

export const cells = {
  ...queueOps,
  finish,
  write,
  cascade,
  invalidate,
  get,
  page,
  counts
};
