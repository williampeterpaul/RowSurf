import { z } from 'zod';

import type { Database } from '@/core/database';
import { engine } from '@/core/engine';
import { queue, type Run } from '@/core/fields/queue';
import { query, type ListOpts } from '@/core/query/rows';
import { rows as where, toolbar } from '@/core/query/where';
import { fields } from '@/core/records/fields';
import type { Scope } from '@/core/scope';
import type Field from '@/shared/entities/field';
import type Item from '@/shared/entities/item';
import type Table from '@/shared/entities/table';
import { BadRequest, NotFound } from '@/core/errors';
import { ref } from '@/shared/schema';
import { selection } from '@/shared/selection';

import tablesService from './tables';

/** The rows a run is on: the items given, or the table's rows `where` picks out, done ones too when forced. */
export type Rows = {
  items?: Item['id'][];
  force?: boolean;
  /** Runs only on the table's rows these pick out, when no items are given. */
  where?: Omit<ListOpts, 'table'>;
};

type Create = Rows & { id: Table['id']; fields?: Field['id'][] };

/** Runs columns on a table's rows, or on `items`, along with the columns they read that need it. */
const create = (
  db: Database,
  scope: Scope,
  { id, fields: ids = [], items, force, where: filter }: Create
): Run => {
  const table = tablesService.get(db, id, scope);
  const columns = fields.columns(db, table.id);

  for (const target of ids) {
    const column = columns.find((entry) => entry.id === target);

    if (!column) throw new NotFound('Column', target);

    if (!column.runnable) throw new BadRequest('This column does not run');
  }

  const result = queue.fields(db, scope, table, ids, {
    items: items ?? query.match(db, scope, table.id, filter),
    force
  });

  engine.schedule(db, [table.id]);

  return result;
};

const rows = {
  items: z
    .array(ref.row)
    .max(selection.max)
    .optional()
    .describe('Only these rows'),
  force: z.boolean().optional().describe('Run rows that are already done too')
};

const schemas = {
  create: z.object({
    id: ref.table,
    fields: z
      .array(ref.column)
      .max(100)
      .optional()
      .describe(
        'The columns to run, by their IDs from column_list; none when omitted'
      ),
    ...rows,
    where: toolbar.rows.optional()
  }),
  column: z.object({
    id: ref.column.describe('The column to run, by its ID from column_list'),
    table: ref.table.describe(
      'The table to run it in, by its ID from table_list'
    ),
    ...rows,
    where: where
      .omit({ table: true, sort: true })
      .optional()
      .describe("Only the table's rows this matches")
  })
};

const service = {
  schemas,
  create
};

export default service;
