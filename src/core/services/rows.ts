import { v7 } from 'uuid';
import { z } from 'zod';

import type { Database } from '@/core/database';
import { selection } from '@/shared/selection';
import type Field from '@/shared/entities/field';
import {
  item as itemTable,
  type default as Item
} from '@/shared/entities/item';
import type Table from '@/shared/entities/table';
import type { Row } from '@/shared/entities/row';
import { BadRequest } from '@/core/errors';
import { types } from '@/shared/fields/types';
import { engine } from '@/core/engine';
import { values as cellValues } from '@/core/fields/propagate';
import { query, type ListOpts } from '@/core/query/rows';
import { publish } from '@/core/realtime';
import { cells } from '@/core/records/cells';
import { fields } from '@/core/records/fields';
import { rows, type Values } from '@/core/records/rows';
import { routes } from '@/core/routes';
import { ref } from '@/shared/schema';

import tablesService from './tables';
import type { Scope } from '@/core/scope';

const sizeChunk = 500;

const chunks = <T>(items: T[]): T[][] =>
  Array.from({ length: Math.ceil(items.length / sizeChunk) }, (_, i) =>
    items.slice(i * sizeChunk, (i + 1) * sizeChunk)
  );

type Value = string | number | boolean | null;

type Create = { id: Table['id']; rows: Record<Field['id'], Value>[] };

type Items = { id: Table['id']; items: Item['id'][] };

type Link = Items & { origin: Table['id'] };

type Failure = { item: Item['id']; error: string };

const list = (
  db: Database,
  scope: Scope,
  opts: ListOpts
): { data: Row[]; count: number } => {
  const items = query.ids(db, scope, opts);
  const count =
    opts.take !== undefined || opts.skip
      ? query.count(db, scope, opts)
      : items.length;
  const columns = fields.columns(db, opts.table);
  const lookup = new Map<Item['id'], Row>();

  for (const chunk of chunks(items))
    for (const row of cells.page(db, opts.table, columns, chunk))
      lookup.set(row.item.id, row);

  return { data: items.flatMap((item) => lookup.get(item) ?? []), count };
};

const create = (
  db: Database,
  scope: Scope,
  { id, rows: data }: Create
): { items: Item['id'][]; failures: Failure[] } => {
  tablesService.get(db, id, scope);

  const columns = fields
    .columns(db, id)
    .filter(({ type }) => types[type].editable);

  const keys = [...new Set(data.flatMap(Object.keys))].filter(
    (key) => !columns.some((column) => column.id === key)
  );

  if (keys.length)
    throw new BadRequest(
      `Not columns of the table that take typed values: ${keys.join(', ')}`
    );

  const items = data.map(() => v7());
  const failures: Failure[] = [];
  const values: Values = Object.fromEntries(items.map((item) => [item, {}]));

  for (const column of columns)
    for (const [index, row] of data.entries()) {
      if (!(column.id in row)) continue;

      const value = cellValues.parse(column, row[column.id]);

      if (value === undefined)
        failures.push({
          item: items[index],
          error: `Not a value for ${column.control} column`
        });
      else values[items[index]][column.id] = value;
    }

  for (const chunk of chunks(items))
    db.insert(itemTable)
      .values(chunk.map((item) => ({ id: item, workspaceId: scope.workspace })))
      .run();

  // A value given in a column that runs counts as its run, so running the column leaves it be.
  for (const column of columns)
    if (column.runnable)
      cells.finish(
        db,
        column.id,
        items.filter((item) => values[item][column.id] != null)
      );

  const tables = routes.add(db, scope, id, items, { data: values });
  if (tables.length) engine.schedule(db, tables);

  return { items, failures };
};

const link = (
  db: Database,
  scope: Scope,
  { id, origin, items }: Link
): void => {
  tablesService.get(db, id, scope);
  tablesService.get(db, origin, scope);

  const tables = routes.add(db, scope, id, items, { origin });
  if (tables.length) engine.schedule(db, tables);
};

const remove = (db: Database, scope: Scope, { id, items }: Items): void => {
  tablesService.get(db, id, scope);
  cells.unqueue(db, id, items);
  rows.purge(db, scope.workspace, id, items);
  publish(scope.workspace, 'row', { id });
};

const value = z
  .union([z.string(), z.number(), z.boolean()])
  .nullable()
  .describe('What to put in the cell, or null to leave it empty');

const selectionItems = z.array(ref.row).max(selection.max).describe('The rows');

const target = ref.table.describe(
  'The table to add them to, by its ID from table_list'
);

const schemas = {
  create: z.object({
    id: target,
    rows: z
      .array(z.record(ref.column, value))
      .min(1)
      .max(1000)
      .describe(
        "The rows to add, each by a column's ID to what to put in its cell"
      )
  }),
  link: z.object({
    id: target,
    origin: ref.table.describe(
      'The table to take them and their values from, by its ID from table_list'
    ),
    items: selectionItems
  }),
  remove: z.object({
    id: ref.table.describe(
      'The table to delete them from, by its ID from table_list'
    ),
    items: selectionItems
  })
};

const service = {
  schemas,
  list,
  create,
  link,
  remove
};

export default service;
