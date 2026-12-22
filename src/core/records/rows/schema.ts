import { eq, sql } from 'drizzle-orm';

import { sqlList, type Database } from '@/core/database';
import type { Value } from '@/shared/entities/cell';
import {
  field as fieldTable,
  type default as Field
} from '@/shared/entities/field';
import type Table from '@/shared/entities/table';
import { clipboard } from '@/shared/fields/clipboard';
import { columns as columnFilters } from '@/shared/registries/filters/columns';
import { parseJSON } from '@/shared/util';

const columnsBase = ['id', 'item', 'createdAt', 'updatedAt'];

// SQLite keeps booleans as 1 or 0, and objects as JSON text.
export const parseCellValue = (
  { control }: Pick<Field, 'control'>,
  value: unknown
): Value =>
  control === 'boolean' && typeof value === 'number'
    ? value !== 0
    : control === 'object' || control === 'json'
    ? parseJSON(value, value as Value)
    : (value as Value);

/** Whether the field holds text, which search reads and sorts take whatever the case. */
const isText = ({ control }: Pick<Field, 'control'>): boolean =>
  control === 'text' || control === 'select';

/** A value as a column of the control keeps it, so SQLite compares it with the column's others: read from its text as a pasted cell is, or an object as itself; none for what it can't be. */
const cast = (control: Field['control'], value: Value): Value => {
  if (value == null) return null;

  if (control === 'object' || control === 'json')
    return typeof value === 'object' ? value : null;

  const text = clipboard.text(value);

  return isText({ control })
    ? text ?? null
    : clipboard.read({ control, metadata: {} }, text ?? '') ?? null;
};

/** Where a field's values are in SQL: its column in its table's. */
const column = ({ id, tableId }: Pick<Field, 'id' | 'tableId'>): string =>
  `"${tableId}"."${id}"`;

/** A text or select column's search index. */
const search = (field: Field['id']): string => `${field}_search`;

/**
 * What the table's SQL holds besides its columns, by name: an index of its rows in order, which the
 * grid's listing and counts read rather than the rows themselves, one on each column rules and sorts
 * read, and a search index on each text column, of the rows with a value there, which triggers keep up.
 */
const objects = (table: Table['id'], fields: Field[]): Map<string, string> =>
  new Map([
    [`${table}_id`, `CREATE INDEX "${table}_id" ON "${table}" ("id")`],
    ...fields
      .filter(columnFilters.isFilterable)
      .map((field): [string, string] => [
        field.id,
        `CREATE INDEX "${field.id}" ON "${table}" ("${field.id}"${
          isText(field) ? ' COLLATE NOCASE' : ''
        })`
      ]),
    ...fields.filter(isText).flatMap(({ id }): Array<[string, string]> => {
      const index = search(id);
      const remove = `INSERT INTO "${index}" ("${index}", rowid, "${id}") SELECT 'delete', OLD."id", OLD."${id}" WHERE OLD."${id}" IS NOT NULL;`;
      const insert = `INSERT INTO "${index}" (rowid, "${id}") SELECT NEW."id", NEW."${id}" WHERE NEW."${id}" IS NOT NULL;`;

      return [
        [
          index,
          `CREATE VIRTUAL TABLE "${index}" USING fts5("${id}", content = '${table}', content_rowid = 'id', tokenize = 'trigram', columnsize = 0)`
        ],
        [
          `${id}_insert`,
          `CREATE TRIGGER "${id}_insert" AFTER INSERT ON "${table}" BEGIN ${insert} END`
        ],
        [
          `${id}_update`,
          `CREATE TRIGGER "${id}_update" AFTER UPDATE OF "${id}" ON "${table}" BEGIN ${remove} ${insert} END`
        ],
        [
          `${id}_delete`,
          `CREATE TRIGGER "${id}_delete" AFTER DELETE ON "${table}" BEGIN ${remove} END`
        ]
      ];
    })
  ]);

/**
 * Brings the table's SQL in line with its fields: a column for each, an index on each column rules and
 * sorts read, and a search index on each text column. SQLite keeps what made each, so what would be
 * made differently now is made again, and a search index made again reads its column's values afresh,
 * of which a new column has none.
 */
const sync = (db: Database, table: Table['id']): void => {
  const fields = db
    .select()
    .from(fieldTable)
    .where(eq(fieldTable.tableId, table))
    .all();
  const target = objects(table, fields);

  db.transaction((tx) => {
    const columns = tx.all<{ name: string }>(
      sql`SELECT "name" FROM pragma_table_info(${table})`
    );
    const items = tx.all<{ type: string; name: string; sql: string }>(sql`
      SELECT "type", "name", "sql" FROM "sqlite_master"
      WHERE ("tbl_name" = ${table} AND "type" IN ('index', 'trigger') AND "sql" IS NOT NULL)
        OR "name" IN (${sqlList(columns.map(({ name }) => search(name)))})
      ORDER BY "type" DESC`);
    const match = new Set(
      items
        .filter((item) => target.get(item.name) === item.sql)
        .map(({ name }) => name)
    );

    for (const { type, name } of items)
      if (!match.has(name))
        tx.run(sql.raw(`DROP ${type.toUpperCase()} "${name}"`));

    if (!columns.length)
      tx.run(
        sql.raw(`CREATE TABLE "${table}" (
        "id" INTEGER PRIMARY KEY,
        "item" varchar NOT NULL UNIQUE REFERENCES "item" ("id") ON DELETE CASCADE,
        "createdAt" datetime NOT NULL DEFAULT (datetime('now')),
        "updatedAt" datetime NOT NULL DEFAULT (datetime('now'))
      )`)
      );

    for (const { name } of columns)
      if (!columnsBase.includes(name) && !fields.some(({ id }) => id === name))
        tx.run(sql.raw(`ALTER TABLE "${table}" DROP COLUMN "${name}"`));

    // BLOB is SQLite's type for any value, which keeps the type it was written with. Unlike no type,
    // it makes SQLite reckon a value wider than a row's id, so a count no index serves reads the rows
    // in order through the narrowest index, theirs, rather than through the newest column's.
    for (const { id } of fields)
      if (!columns.some(({ name }) => name === id))
        tx.run(sql.raw(`ALTER TABLE "${table}" ADD COLUMN "${id}" BLOB`));

    for (const [name, statement] of target)
      if (!match.has(name)) tx.run(sql.raw(statement));

    for (const { name } of columns) {
      const index = search(name);

      if (target.has(index) && !match.has(index))
        tx.run(
          sql.raw(
            `INSERT INTO "${index}" (rowid, "${name}") SELECT "id", "${name}" FROM "${table}" WHERE "${name}" IS NOT NULL`
          )
        );
    }
  });
};

/** Drops the table's SQL, and its rows and values with it. */
const drop = (db: Database, table: Table['id']): void => {
  for (const { name } of db.all<{ name: string }>(
    sql`SELECT "name" FROM pragma_table_info(${table})`
  ))
    db.run(sql.raw(`DROP TABLE IF EXISTS "${search(name)}"`));

  db.run(sql.raw(`DROP TABLE IF EXISTS "${table}"`));
};

export const schema = { isText, cast, column, search, sync, drop };
