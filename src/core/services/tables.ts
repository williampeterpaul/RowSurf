import { and, asc, eq, isNull, max, sql } from 'drizzle-orm';
import { v7 } from 'uuid';
import { z } from 'zod';

import type { Database } from '@/core/database';
import { group } from '@/shared/jobs';
import { filterNullish, pick } from '@/shared/util';
import type { Scalar } from '@/shared/entities/cell';
import { field, type default as Field } from '@/shared/entities/field';
import { folder, type default as Folder } from '@/shared/entities/folder';
import { table, type default as Table } from '@/shared/entities/table';
import { properties } from '@/shared/fields/controls';
import { types } from '@/shared/fields/types';
import { page, ref } from '@/shared/schema';
import { NotFound } from '@/core/errors';
import { scripts } from '@/core/fields/script';
import { publish } from '@/core/realtime';
import { fields } from '@/core/records/fields';
import { rows } from '@/core/records/rows';

import folders from './folders';
import jobs from './jobs';
import type { Scope } from '@/core/scope';

interface ListOpts {
  take?: number;
  skip?: number;
}

type Create = Partial<Pick<Table, 'name'>>;

type Update = Pick<Table, 'id'> & Partial<Pick<Table, 'name' | 'auto'>>;

type TableListed = Table & {
  folder?: Pick<Folder, 'id' | 'name' | 'position'> | null;
};

const list = (
  db: Database,
  scope: Scope,
  opts: ListOpts = {}
): { data: TableListed[]; count: number } => {
  const condition = eq(table.workspaceId, scope.workspace);
  const data = db.query.table
    .findMany({
      where: condition,
      with: {
        folder: { columns: { id: true, name: true, position: true } }
      },
      orderBy: [asc(table.createdAt), asc(table.id)],
      limit: opts.take,
      offset: opts.skip
    })
    .sync();
  const count =
    opts.take !== undefined || opts.skip
      ? db
          .select({ count: sql<number>`COUNT(*)` })
          .from(table)
          .where(condition)
          .get()!.count
      : data.length;

  return { data, count };
};

const get = (db: Database, id: Table['id'], scope: Scope): Table => {
  const entity = db
    .select()
    .from(table)
    .where(and(eq(table.id, id), eq(table.workspaceId, scope.workspace)))
    .get();

  if (!entity) throw new NotFound('Table', id);

  return entity;
};

const create = (db: Database, scope: Scope, data: Create): Table => {
  const tableMax = db
    .select({ value: max(table.position) })
    .from(table)
    .where(and(eq(table.workspaceId, scope.workspace), isNull(table.folderId)))
    .get();
  const folderMax = db
    .select({ value: max(folder.position) })
    .from(folder)
    .where(eq(folder.workspaceId, scope.workspace))
    .get();
  const position = Math.max(tableMax?.value ?? -1, folderMax?.value ?? -1) + 1;

  const entity = db.transaction((tx) => {
    const row = tx
      .insert(table)
      .values({
        name: data.name,
        position,
        workspaceId: scope.workspace
      })
      .returning()
      .get();

    // A table starts with a column to type in.
    tx.insert(field)
      .values({
        name: 'Name',
        type: 'static',
        control: 'text',
        workspaceId: scope.workspace,
        tableId: row.id
      })
      .run();

    rows.sync(tx, row.id);

    return row;
  });

  publish(scope.workspace, 'table');

  return entity;
};

/** Copies a table with its columns, rows and values, running nothing: a cell still to run is left out. */
const duplicate = (db: Database, id: Table['id'], scope: Scope): Table => {
  const origin = get(db, id, scope);
  const columns = fields.columns(db, id);
  const ids = new Map(columns.map((column) => [column.id, v7()]));
  // Columns name each other by id throughout their settings, so each id is swapped in the text.
  const replace = <T>(value: T): T =>
    JSON.parse(
      [...ids].reduce(
        (text, [from, to]) => text.replaceAll(from, to),
        JSON.stringify(value)
      )
    );
  const copies = columns.map((column) => ({
    ...column,
    id: replace(column.id),
    metadata: replace(column.metadata),
    condition: replace(column.condition)
  }));

  const entity = db.transaction((tx) => {
    // It shares the original's position, where the list puts the older first.
    const row = tx
      .insert(table)
      .values({
        ...pick(origin, 'position', 'folderId', 'workspaceId'),
        name: `${origin.name} copy`,
        auto: replace(origin.auto)
      })
      .returning()
      .get();

    if (copies.length)
      tx.insert(field)
        .values(
          copies.map((column) => ({
            ...scripts.rehash(column, copies),
            tableId: row.id
          }))
        )
        .run();

    rows.sync(tx, row.id);
    rows.copy(tx, id, row.id, ids);

    return row;
  });

  publish(scope.workspace, 'table');

  return entity;
};

/** Makes a table of a column's objects: each on the row it came from, with a Manual column for each property. */
const extract = (db: Database, id: Field['id'], scope: Scope): Table => {
  const source = db.select().from(field).where(eq(field.id, id)).get()!;
  const origin = get(db, source.tableId, scope);
  const entries = rows.values(db, source).filter(({ value }) => value !== null);
  // A json column's rows can each hold other keys, and the table has them all.
  const merged = entries.reduce(
    (result, { value }) =>
      Object.assign(result, filterNullish(value as Record<string, Scalar>)),
    {}
  );
  const columns = properties(source, merged).map((property) => ({
    ...property,
    id: v7(),
    metadata: { property: property.id, options: property.options }
  }));

  const entity = db.transaction((tx) => {
    const row = tx
      .insert(table)
      .values({
        ...pick(origin, 'position', 'folderId', 'workspaceId'),
        name: source.name
      })
      .returning()
      .get();

    tx.insert(field)
      .values(
        columns.map(({ options, ...column }, position) => ({
          ...column,
          type: 'static' as const,
          metadata: { options },
          position,
          workspaceId: scope.workspace,
          tableId: row.id
        }))
      )
      .run();
    rows.sync(tx, row.id);
    rows.add(
      tx,
      scope.workspace,
      row.id,
      entries.map(({ item }) => item),
      Object.fromEntries(
        entries.map(({ item, value }) => [
          item,
          Object.fromEntries(
            columns.map((column) => [
              column.id,
              types.property.compute.cell(column, value)
            ])
          )
        ])
      )
    );

    return row;
  });

  publish(scope.workspace, 'table');

  return entity;
};

const update = (db: Database, scope: Scope, { id, ...data }: Update): Table => {
  const ids = data.auto;
  const auto = ids
    ? fields
        .columns(db, id)
        .filter((column) => column.runnable && ids.includes(column.id))
        .map((column) => column.id)
    : undefined;

  const entity = db
    .update(table)
    .set({ name: data.name, auto })
    .where(and(eq(table.id, id), eq(table.workspaceId, scope.workspace)))
    .returning()
    .get();

  if (!entity) throw new NotFound('Table', id);

  publish(scope.workspace, 'table');
  // Columns list whether they run on their own, from the table's `auto`.
  if (auto) publish(scope.workspace, 'field');

  return entity;
};

const remove = (db: Database, id: Table['id'], scope: Scope): void => {
  get(db, id, scope);
  jobs.cancel(db, [group.fields(id)]);
  db.transaction((tx) => {
    rows.drop(tx, id);
    tx.delete(table).where(eq(table.id, id)).run();
  });
  rows.clean(db, scope.workspace);
  folders.clean(db, scope);
  publish(scope.workspace, 'table');
};

const settings = z.object({
  name: z.string().min(1).max(200).optional().describe('What to call it')
});

const schemas = {
  list: page(100),
  create: settings,
  update: settings.extend({
    id: ref.table,
    auto: z
      .array(ref.column)
      .max(100)
      .optional()
      .describe(
        'The columns it runs on new rows. This replaces the list: include the current ones to keep them'
      )
  })
};

const service = {
  schemas,
  list,
  get,
  create,
  duplicate,
  extract,
  update,
  remove
};

export default service;
