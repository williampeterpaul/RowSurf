import { and, eq, inArray, sql } from 'drizzle-orm';

import { sqlList, type Database } from '@/core/database';
import { states } from '@/shared/cells';
import { cell, type default as Cell, type Value } from '@/shared/entities/cell';
import { field, type default as Field } from '@/shared/entities/field';
import type Item from '@/shared/entities/item';
import type Table from '@/shared/entities/table';
import { group } from '@/shared/jobs';

import { fields as fieldRecords } from '../fields';
import { rows } from '../rows';

export type CellEntry = Pick<Cell, 'id' | 'itemId' | 'updatedAt'>;

export type CacheEntry = Pick<Cell, 'metadata' | 'hash'> & { value: Value };

export type Result =
  | ({ state: 'done' } & CacheEntry)
  | { state: 'skipped' }
  | { state: 'error'; error: string };

/** Marks the fields' cells to run, for every row of the table or only `items`; the cells it marked. */
const queue = (
  db: Database,
  table: Table['id'],
  fields: Field['id'][],
  { items, force = false }: { items?: Item['id'][]; force?: boolean } = {}
): Array<{ item: Item['id']; field: Field['id']; state: Cell['state'] }> => {
  if (!fields.length || items?.length === 0) return [];

  // A cell already queued or running stays as it is, and one done or skipped is only queued again when forced.
  // The `WHERE` on the select is what lets SQLite read `ON CONFLICT` as the upsert's.
  return db.all<{ item: Item['id']; field: Field['id']; state: Cell['state'] }>(
    sql`
    INSERT INTO "cell" ("id", "itemId", "fieldId", "state", "group")
    SELECT uuidv7(), e."item", f."id", 'queued', ${group.fields(table)}
    FROM "field" f, ${sql.raw(`"${table}"`)} e
    WHERE f."id" IN (${sqlList(fields)})${
      items ? sql` AND e."item" IN (${sqlList(items)})` : sql``
    }
    ON CONFLICT ("itemId", "fieldId") DO UPDATE
      SET "state" = 'queued', "group" = excluded."group", "updatedAt" = CURRENT_TIMESTAMP
      WHERE "cell"."state" NOT IN (${sqlList(states.run)})${
      force ? sql`` : sql` AND "cell"."state" NOT IN (${sqlList(states.end)})`
    }
    RETURNING "itemId" AS "item", "fieldId" AS "field", "state"`
  );
};

/**
 * The field's cells the table's run queued on its rows, oldest row first as the grid shows them,
 * each with its item. A cell whose item still has one of `upstream` queued or running waits, so it
 * reads what that one writes.
 */
const batch = (
  db: Database,
  table: Table['id'],
  fieldId: Field['id'],
  limit: number,
  upstream: Field['id'][] = []
): CellEntry[] =>
  db
    .all<{ id: Cell['id']; itemId: Item['id']; updatedAt: string }>(
      sql`
      SELECT c."id", c."itemId", c."updatedAt"
      FROM "cell" c
      INNER JOIN ${sql.raw(`"${table}"`)} r ON r."item" = c."itemId"
      WHERE c."group" = ${group.fields(table)}
        -- IDX_CELL_GROUP's own condition, so SQLite reads the queue through it, not every cell of the field.
        AND c."state" IN ('queued', 'reserved', 'running')
        AND c."fieldId" = ${fieldId}
        AND c."state" = 'queued'${
          upstream.length
            ? sql` AND NOT EXISTS (
                SELECT 1 FROM "cell" u
                WHERE u."itemId" = c."itemId"
                  AND u."fieldId" IN (${sqlList(upstream)})
                  AND u."state" IN (${sqlList(states.run)})
              )`
            : sql``
        }
      ORDER BY r."id" ASC, c."id" ASC
      LIMIT ${limit}`
    )
    .map(({ id, itemId, updatedAt }) => ({
      id,
      itemId,
      updatedAt: rows.date(updatedAt)
    }));

/** Moves the cells that are still queued to reserved; the ones it moved. */
const reserve = (db: Database, ids: Cell['id'][]): Cell['id'][] => {
  if (!ids.length) return [];

  // Only a cell still queued moves, so of two dispatches reading the same page, one gets each cell.
  return db
    .all<{ id: Cell['id'] }>(
      sql`
      UPDATE "cell" SET "state" = 'reserved', "updatedAt" = CURRENT_TIMESTAMP
      WHERE "id" IN (${sqlList(ids)}) AND "state" = 'queued'
      RETURNING "id"`
    )
    .map(({ id }) => id);
};

const start = (db: Database, ids: Cell['id'][]): Cell['id'][] => {
  if (!ids.length) return [];

  return db
    .all<{ id: Cell['id'] }>(
      sql`
      UPDATE "cell" SET "state" = 'running', "updatedAt" = CURRENT_TIMESTAMP
      WHERE "id" IN (${sqlList(ids)}) AND "state" = 'reserved'
      RETURNING "id"`
    )
    .map(({ id }) => id);
};

/** Moves running cells back to reserved, while their request waits to be retried. */
const release = (db: Database, ids: Cell['id'][]): void => {
  db.run(sql`
    UPDATE "cell" SET "state" = 'reserved', "updatedAt" = CURRENT_TIMESTAMP
    WHERE "id" IN (${sqlList(ids)}) AND "state" = 'running'`);
};

/** The cells of these still running, with their items, newest item first. */
const entries = (db: Database, ids: Cell['id'][]): CellEntry[] => {
  if (!ids.length) return [];

  return db
    .all<{ id: Cell['id']; itemId: Item['id']; updatedAt: string }>(
      sql`
      SELECT c."id", c."itemId", c."updatedAt"
      FROM "cell" c
      INNER JOIN "item" i ON i."id" = c."itemId"
      WHERE c."id" IN (${sqlList(ids)}) AND c."state" = 'running'
      ORDER BY i."createdAt" DESC, c."id" ASC`
    )
    .map(({ id, itemId, updatedAt }) => ({
      id,
      itemId,
      updatedAt: rows.date(updatedAt)
    }));
};

/** The items of these with a cell in the table still to run. */
const open = (
  db: Database,
  table: Table['id'],
  items: Item['id'][]
): Item['id'][] => {
  if (!items.length) return [];

  return db
    .all<{ item: Item['id'] }>(
      sql`
      SELECT DISTINCT "itemId" AS "item" FROM "cell"
      WHERE "state" IN (${sqlList(states.run)}) AND "itemId" IN (${sqlList(
        items
      )})
        AND "fieldId" IN (SELECT "id" FROM "field" WHERE "tableId" = ${table})`
    )
    .map(({ item }) => item);
};

const count = (
  db: Database,
  table: Table['id'],
  fieldId: Field['id']
): number =>
  db.get<{ count: number }>(sql`
    SELECT COUNT(*) AS "count" FROM "cell"
    WHERE "fieldId" = ${fieldId} AND "group" = ${group.fields(table)}
      AND "state" IN ('reserved', 'running')`)!.count;

/** Puts what was reserved or running when the app stopped back in the queue, but for a send, which may have gone out and ends as an error; the items whose sends it ended, each with its table. */
const requeue = (
  db: Database
): Array<{ item: Item['id']; table: Table['id'] }> => {
  const records = db.all<{ item: Item['id']; table: Table['id'] }>(sql`
    UPDATE "cell" SET "state" = 'error', "hash" = NULL, "updatedAt" = CURRENT_TIMESTAMP,
      "error" = 'May have been sent: RowSurf closed before it heard back. Check before you run it again'
    WHERE "state" = 'running'
      AND "fieldId" IN (SELECT "id" FROM "field" WHERE "type" LIKE 'action_%')
    RETURNING "itemId" AS "item",
      (SELECT "tableId" FROM "field" WHERE "id" = "fieldId") AS "table"`);

  db.run(sql`
    UPDATE "cell" SET "state" = 'queued', "updatedAt" = CURRENT_TIMESTAMP
    WHERE "state" IN ('reserved', 'running')`);

  return records;
};

/** The groups with cells still to run. */
const groups = (db: Database): string[] =>
  db
    .all<{ group: string }>(
      sql`
      SELECT DISTINCT "group" FROM "cell" WHERE "state" IN (${sqlList(
        states.run
      )})`
    )
    .map(({ group }) => group);

/**
 * The responses the workspace already has to these exact inputs, by hash. Only a
 * value worked out keeps a hash, and the hash is its inputs, so any cell still carrying it
 * responds for them, whatever state it is in now: the cell querying included.
 */
const cache = (
  db: Database,
  workspace: string,
  hashes: string[]
): Map<string, CacheEntry> => {
  if (!hashes.length) return new Map();

  const list = db
    .select({
      itemId: cell.itemId,
      fieldId: cell.fieldId,
      tableId: field.tableId,
      control: field.control,
      metadata: cell.metadata,
      hash: cell.hash
    })
    .from(cell)
    .innerJoin(field, eq(cell.fieldId, field.id))
    .where(
      and(
        inArray(cell.hash, [...new Set(hashes)]),
        eq(field.workspaceId, workspace)
      )
    )
    .all();
  const lookup = new Map<string, Value>();

  for (const [id, entriesGroup] of Map.groupBy(
    list,
    (entry) => entry.fieldId
  ))
    for (const { item, value } of rows.values(
      db,
      {
        id,
        tableId: entriesGroup[0].tableId,
        control: entriesGroup[0].control
      },
      entriesGroup.map((entry) => entry.itemId)
    ))
      lookup.set(`${item}:${id}`, value);

  return new Map(
    list.map(({ itemId, fieldId, metadata, hash }) => [
      hash!,
      {
        metadata,
        hash,
        value: lookup.get(`${itemId}:${fieldId}`) ?? null
      }
    ])
  );
};

/**
 * Ends the field's cells, each with its result: a running one with its value, a reserved one as
 * skipped, with none, or either with what went wrong. The ones it ended, which leaves out a cell no
 * longer reserved or running, as when it saved already or its job was cancelled, and the items
 * whose value that changed.
 */
const end = (
  db: Database,
  target: Pick<Field, 'id' | 'tableId'>,
  list: Array<{ id: Cell['id']; item: Item['id']; result: Result }>
): { cells: Set<Cell['id']>; items: Item['id'][] } => {
  const ids = new Set<Cell['id']>();
  const results = list.filter(({ result }) => result.state === 'done');
  const entriesSkipped = list.filter(
    ({ result }) => result.state === 'skipped'
  );
  const errors = list.filter(
    (entry): entry is typeof entry & { result: { state: 'error'; error: string } } =>
      entry.result.state === 'error'
  );

  if (results.length) {
    const payload = JSON.stringify(
      Object.fromEntries(results.map(({ id, result }) => [id, result]))
    );

    for (const { id } of db.all<{ id: Cell['id'] }>(sql`
      UPDATE "cell" SET "state" = 'done', "metadata" = e."value" ->> '$.metadata',
        "hash" = e."value" ->> '$.hash', "error" = NULL, "updatedAt" = CURRENT_TIMESTAMP
      FROM json_each(${payload}) e
      WHERE "cell"."id" = e."key" AND "cell"."state" = 'running'
      RETURNING "cell"."id" AS "id"`))
      ids.add(id);
  }

  if (entriesSkipped.length)
    for (const { id } of db.all<{ id: Cell['id'] }>(sql`
      UPDATE "cell" SET "state" = 'skipped', "metadata" = NULL, "hash" = NULL, "error" = NULL,
        "updatedAt" = CURRENT_TIMESTAMP
      WHERE "id" IN (${sqlList(
        entriesSkipped.map(({ id }) => id)
      )}) AND "state" IN ('reserved', 'running')
      RETURNING "id"`))
      ids.add(id);

  for (const [error, entriesError] of Map.groupBy(
    errors,
    ({ result }) => result.error
  ))
    for (const { id } of db.all<{ id: Cell['id'] }>(sql`
      UPDATE "cell" SET "state" = 'error', "error" = ${error}, "hash" = NULL,
        "updatedAt" = CURRENT_TIMESTAMP
      WHERE "id" IN (${sqlList(
        entriesError.map(({ id }) => id)
      )}) AND "state" IN ('reserved', 'running')
      RETURNING "id"`))
      ids.add(id);

  const items = rows.write(
    db,
    target,
    [...results, ...entriesSkipped]
      .filter(({ id }) => ids.has(id))
      .map(({ item, result }) => ({
        item,
        value: 'value' in result ? result.value : null
      }))
  );

  return { cells: ids, items };
};

/**
 * Takes the table's queued cells off the queue, on every row or only `items`, as when its run is
 * stopped or they leave it.
 */
const unqueue = (
  db: Database,
  table: Table['id'],
  items?: Item['id'][]
): void => {
  if (items?.length === 0) return;

  const key = group.fields(table);
  const clause = items ? sql` AND "itemId" IN (${sqlList(items)})` : sql``;

  // A queued or running cell with nothing worked out yet goes back to no cell; one with a value,
  // to stale, as nothing says whether its inputs changed since.
  for (const column of fieldRecords.columns(db, table))
    db.run(sql`
      DELETE FROM "cell"
      WHERE "group" = ${key} AND "fieldId" = ${column.id}
        AND "state" IN (${sqlList(states.run)})${clause}
        AND NOT EXISTS (
          SELECT 1 FROM ${sql.raw(`"${column.tableId}"`)} v
          WHERE v."item" = "cell"."itemId" AND v.${sql.raw(
            `"${column.id}"`
          )} IS NOT NULL
        )`);

  db.run(sql`
    UPDATE "cell" SET "state" = 'stale', "updatedAt" = CURRENT_TIMESTAMP
    WHERE "group" = ${key} AND "state" IN (${sqlList(states.run)})${clause}`);
};

export const queueOps = {
  queue,
  batch,
  reserve,
  start,
  release,
  entries,
  open,
  count,
  requeue,
  groups,
  cache,
  end,
  unqueue
};
