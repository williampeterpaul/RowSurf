import { TRPCError } from '@trpc/server';
import { z } from 'zod';

import { states } from '@/shared/cells';
import { selection } from '@/shared/selection';
import { BadRequest, NotFound } from '@/core/errors';
import { controls } from '@/shared/fields/controls';
import { query } from '@/core/query/rows';
import { rows as where } from '@/core/query/where';
import { fields } from '@/core/records/fields';
import { page, ref } from '@/shared/schema';
import service from '@/core/services/rows';
import type Field from '@/shared/entities/field';
import type { Row } from '@/shared/entities/row';
import { defineTool } from './types';

export const summary = (row: Row, columns: Field[]) => ({
  id: row.item.id,
  added: row.createdAt,
  cells: Object.fromEntries(
    row.cells.flatMap(({ field, state, value }) => {
      const column = columns.find(({ id }) => id === field);

      return column && states.value.includes(state)
        ? [
            [
              column.name,
              controls[column.control].display(value, column.metadata)
            ]
          ]
        : [];
    })
  )
});

const list = defineTool({
  name: 'row_list',
  title: 'List rows',
  description:
    "List a table's rows, each with its ID, when it was added, and its cells that hold a value, by column name. count is how many rows match.",
  capability: 'read',

  input: where.extend(page(20).shape),

  async execute(db, scope, input) {
    query.verify(db, scope, input, input.table);

    const { data, count } = service.list(db, scope, {
      ...input,
      take: input.take ?? 20
    });
    const columns = fields.columns(db, input.table);

    return { count, rows: data.map((row) => summary(row, columns)) };
  }
});

const get = defineTool({
  name: 'row_get',
  title: 'Get a row',
  description:
    'Get one row of a table by its ID: when it was added, and its cells that hold a value, by column name.',
  capability: 'read',

  input: z.object({
    table: ref.table.describe('The table, by its ID from table_list'),
    id: ref.row
  }),

  async execute(db, scope, { table, id }) {
    const { data } = service.list(db, scope, { table, items: [id], take: 1 });

    if (!data.length) throw new NotFound('Row', id);

    return summary(data[0], fields.columns(db, table));
  }
});

const create = defineTool({
  name: 'row_create',
  title: 'Add rows',
  description: `Add new rows to a table, each with what to put in its cells by column ID from column_list; only columns that take typed values can be given. Returns the new rows' IDs, and any cell that failed with why. The table's auto columns run on the rows it adds, so it asks first above ${selection.confirm} rows.`,
  capability: 'write',

  input: service.schemas.create,

  async preview(db, scope, { rows }) {
    return rows.length > selection.confirm ? { rows: rows.length } : undefined;
  },

  async execute(db, scope, input) {
    return service.create(db, scope, input);
  }
});

const link = defineTool({
  name: 'row_link',
  title: 'Add rows to other tables',
  description: `Add rows of one table, by their IDs from row_list, to others: up to 10 tables and ${selection.max} rows per call. The rows stay where they are, and a copy of their values fills the other table's columns of the same name that take typed values, counting as those columns' runs. A row a table holds already is left as it is. A failing table does not stop the others. Each table's auto columns run on the rows it adds, so it asks first above ${selection.confirm} rows.`,
  capability: 'write',

  input: z.object({
    tables: z
      .array(service.schemas.link)
      .min(1)
      .max(10)
      .describe('The tables to add rows to, each with its rows')
  }),

  async preview(db, scope, { tables }) {
    const rows = tables.reduce((total, { items }) => total + items.length, 0);

    return rows > selection.confirm ? { rows } : undefined;
  },

  async execute(db, scope, { tables }) {
    if (
      tables.reduce((total, { items }) => total + items.length, 0) >
      selection.max
    )
      throw new BadRequest(`Up to ${selection.max} rows at a time`);

    const results = [];

    for (const { id, origin, items } of tables) {
      try {
        service.link(db, scope, { id, origin, items });

        results.push({ id, count: items.length });
      } catch (error) {
        results.push({
          id,
          error:
            error instanceof TRPCError
              ? error.message
              : 'Unable to process request'
        });
      }
    }

    return { results };
  }
});

const remove = defineTool({
  name: 'row_delete',
  title: 'Delete rows',
  description: `Delete rows from a table: the given rows, or those where matches, up to ${selection.max.toLocaleString()} per call; when more is true, call again for the rest. Rows leave the table, and a row no table holds any more is deleted with its cells. It asks first above ${
    selection.confirm
  } rows.`,
  capability: 'destructive',

  input: service.schemas.remove.extend({
    items: service.schemas.remove.shape.items
      .optional()
      .transform((value) => (value?.length ? value : undefined)),
    where: where
      .omit({ table: true, sort: true })
      .optional()
      .describe("Which of the table's rows to delete")
  }),

  async preview(db, scope, { id, items, where }) {
    if (where) query.verify(db, scope, where, id);

    const matches =
      items?.length ??
      (where ? query.count(db, scope, { ...where, table: id }) : 0);
    const rows = Math.min(matches, selection.max);

    return rows > selection.confirm
      ? { rows, ...(matches > rows && { matches }) }
      : undefined;
  },

  async execute(db, scope, { id, items, where }) {
    if (where) query.verify(db, scope, where, id);

    const ids =
      items ??
      (where &&
        query.ids(db, scope, {
          ...where,
          table: id,
          take: selection.max + 1
        }));

    if (!ids) throw new BadRequest('Give items, or where to find them');

    const batch = ids.slice(0, selection.max);

    service.remove(db, scope, { id, items: batch });

    return { id, count: batch.length, more: ids.length > selection.max };
  }
});

export default [list, get, create, link, remove];
