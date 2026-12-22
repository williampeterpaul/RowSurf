import { eq, sql, type SQL } from 'drizzle-orm';
import { SQLiteSyncDialect } from 'drizzle-orm/sqlite-core';

import { sqlList, type Database } from '@/core/database';
import { search } from '@/core/query/search';
import { fields as fieldRecords } from '@/core/records/fields';
import { rows } from '@/core/records/rows';
import { where as rulesWhere, type ColumnMap } from '@/core/rules/sql';
import type { Scope } from '@/core/scope';
import { states } from '@/shared/cells';
import { timestamp } from '@/shared/entities/columns';
import type Item from '@/shared/entities/item';
import type Route from '@/shared/entities/route';
import {
  table as tableEntity,
  type default as Table
} from '@/shared/entities/table';
import type { Order } from '@/shared/query/sort';
import { columns as columnFilters } from '@/shared/registries/filters/columns';
import { members, type Ruleset } from '@/shared/rules/match';
import { selection } from '@/shared/selection';

import { filters, verify } from './filters';

export interface ListOpts {
  table: Table['id'];
  take?: number;
  skip?: number;
  query?: string;
  sort?: Order;
  rules?: Ruleset;
  dateAdded?: { from?: Date; to?: Date };
  exclude?: Table['id'];
  route?: Route['id'];
  items?: Item['id'][];
}

const dialect = new SQLiteSyncDialect();

type Parts = { from: SQL; where: SQL; order: SQL };

/** The table's rows `opts` picks out, in order; none for a table not in the workspace. */
const build = (
  db: Database,
  scope: Scope,
  opts: ListOpts
): Parts | undefined => {
  const { table } = opts;
  const entities = db
    .select({ id: tableEntity.id })
    .from(tableEntity)
    .where(eq(tableEntity.workspaceId, scope.workspace))
    .all();

  if (!entities.some(({ id }) => id === table)) return undefined;

  const fields = fieldRecords.columns(db, table);
  const tableRef = `"${table}"`;
  const tablesOther = entities.filter(({ id }) => id !== table);
  const columns: ColumnMap = {
    tables: {
      from: `(${
        tablesOther
          .map(({ id }) => `SELECT '${id}' AS "table", "item" FROM "${id}"`)
          .join(' UNION ALL ') ||
        'SELECT NULL AS "table", NULL AS "item" WHERE FALSE'
      }) r`,
      where: `r."item" = ${tableRef}."item"`,
      value: 'r."table"'
    },
    ...Object.fromEntries(
      fields.map((field) => [
        columnFilters.path(field.id),
        field.control === 'boolean'
          ? `CASE ${rows.column(
              field
            )} WHEN 1 THEN 'true' WHEN 0 THEN 'false' END`
          : field.control === 'number'
          ? { number: rows.column(field) }
          : rows.column(field)
      ])
    )
  };
  const conditions: SQL[] = [];
  const text = fields.filter(rows.isText);

  // The trigram index can't serve fewer than three characters, so a shorter term reads the row's text.
  const match = search.boolean(opts.query, (term) => {
    const terms = text.map((field) => {
      if (term.length < 3)
        return sql`${sql.raw(rows.column(field))} LIKE '%' || ${term} || '%'`;

      const fts = sql.raw(`"${rows.search(field.id)}"`);

      return sql`${sql.raw(
        `${tableRef}."id"`
      )} IN (SELECT rowid FROM ${fts} WHERE ${fts} MATCH '"' || ${term} || '"')`;
    });

    return terms.length ? sql`(${sql.join(terms, sql` OR `)})` : sql`FALSE`;
  });

  if (match) conditions.push(match);

  if (opts.dateAdded?.from)
    conditions.push(
      sql`${sql.raw(`${tableRef}."createdAt"`)} >= ${timestamp(
        opts.dateAdded.from
      )}`
    );

  if (opts.dateAdded?.to)
    conditions.push(
      sql`${sql.raw(`${tableRef}."createdAt"`)} < ${timestamp(
        opts.dateAdded.to
      )}`
    );

  if (opts.route) {
    const cutoff = sql`(SELECT CASE WHEN v."filterAt" > r."createdAt" THEN v."filterAt" ELSE r."createdAt" END
      FROM "route" r INNER JOIN "view" v ON v."id" = r."viewId" WHERE r."id" = ${opts.route})`;
    const fieldIds = members(opts.rules).flatMap(
      (member) => columnFilters.id(member) ?? []
    );

    conditions.push(
      fieldIds.length
        ? sql`(${sql.raw(`${tableRef}."createdAt"`)} >= ${cutoff} OR EXISTS (
            SELECT 1 FROM "cell" c
            WHERE c."itemId" = ${sql.raw(`${tableRef}."item"`)}
              AND c."fieldId" IN (${sqlList(fieldIds)})
              AND c."state" IN (${sqlList(states.end)})
              AND c."updatedAt" >= ${cutoff}
          ))`
        : sql`${sql.raw(`${tableRef}."createdAt"`)} >= ${cutoff}`
    );
  }

  if (opts.items)
    conditions.push(
      opts.items.length
        ? sql`${sql.raw(`${tableRef}."item"`)} IN (${sqlList(opts.items)})`
        : sql`FALSE`
    );

  if (entities.some(({ id }) => id === opts.exclude))
    conditions.push(
      sql.raw(
        `NOT EXISTS (SELECT 1 FROM "${opts.exclude}" x WHERE x."item" = ${tableRef}."item")`
      )
    );

  if (opts.rules) {
    const clause = rulesWhere(opts.rules, columns);
    if (clause) conditions.push(clause);
  }

  const order: SQL[] = [];

  if (opts.sort) {
    const column = columnFilters.id(opts.sort.by);
    const fieldSort = column && fields.find(({ id }) => id === column);

    if (fieldSort)
      order.push(
        sql.raw(
          `${rows.column(fieldSort)}${
            rows.isText(fieldSort) ? ' COLLATE NOCASE' : ''
          } ${opts.sort.order === 'asc' ? 'ASC' : 'DESC'} NULLS LAST`
        )
      );
  }

  // Ties go by the row's id, so by when it reached the table, which is how the table's indexes
  // order rows of the same value.
  order.push(
    sql.raw(
      `${tableRef}."id" ${
        opts.sort?.by === 'date' && opts.sort.order === 'desc' ? 'DESC' : 'ASC'
      }`
    )
  );

  return {
    from: sql.raw(`FROM ${tableRef}`),
    where: conditions.length
      ? sql`WHERE ${sql.join(conditions, sql` AND `)}`
      : sql``,
    order: sql`ORDER BY ${sql.join(order, sql`, `)}`
  };
};

/** The SQL and bound parameters that list the table's matching row ids in order. */
const statement = (
  db: Database,
  scope: Scope,
  opts: ListOpts
): { sql: string; parameters: unknown[] } | undefined => {
  const parts = build(db, scope, opts);

  if (!parts) return undefined;

  const result = dialect.sqlToQuery(
    sql`SELECT ${sql.raw(`"${opts.table}"."id"`)} ${parts.from} ${
      parts.where
    } ${parts.order}`
  );

  return { sql: result.sql, parameters: result.params };
};

const ids = (db: Database, scope: Scope, opts: ListOpts): Item['id'][] => {
  const parts = build(db, scope, opts);

  if (!parts) return [];

  const limit =
    opts.take != null
      ? sql` LIMIT ${opts.take}`
      : opts.skip
      ? sql` LIMIT -1`
      : sql``;
  const offset = opts.skip ? sql` OFFSET ${opts.skip}` : sql``;

  return db
    .all<{ id: Item['id'] }>(
      sql`SELECT ${sql.raw(`"${opts.table}"."item"`)} AS "id" ${parts.from} ${
        parts.where
      } ${parts.order}${limit}${offset}`
    )
    .map(({ id }) => id);
};

/** How many rows `opts` picks out, in any order. */
const count = (db: Database, scope: Scope, opts: ListOpts): number => {
  const parts = build(db, scope, { ...opts, sort: undefined });

  if (!parts) return 0;

  return db.get<{ count: number }>(
    sql`SELECT COUNT(*) AS "count" ${parts.from} ${parts.where}`
  )!.count;
};

/** The table's rows `where` filters it to, or none when it doesn't. */
const match = (
  db: Database,
  scope: Scope,
  table: Table['id'],
  where: Omit<ListOpts, 'table'> = {}
): Item['id'][] | undefined => {
  const { query: text, dateAdded, rules } = where;

  return text || dateAdded?.from || dateAdded?.to || rules?.rules.length
    ? ids(db, scope, { ...where, table, skip: 0, take: selection.max })
    : undefined;
};

export const query = { statement, ids, count, filters, verify, match };
