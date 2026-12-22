import { z } from 'zod';

import { rows as where, toolbar } from '@/core/query/where';
import { ref } from '@/shared/schema';
import service, { type ViewListed } from '@/core/services/views';
import { defineTool } from './types';

const summary = (view: ViewListed) => ({
  id: view.id,
  name: view.name,
  table: { id: view.table.id, name: view.table.name },
  where: toolbar.rows.safeParse({ ...view.filters, table: view.table.id }).data,
  destinations: view.destinations.map(({ id, name }) => ({ id, name }))
});

const list = defineTool({
  name: 'view_list',
  title: 'List views',
  description:
    "List a table's views in the order they push, and the views of other tables that push into it. A view is a saved where on a table's rows.",
  capability: 'read',

  input: service.schemas.list,

  async execute(db, scope, { table }) {
    const data = service.list(db, scope, { table });

    return { count: data.length, views: data.map(summary) };
  }
});

const create = defineTool({
  name: 'view_create',
  title: 'Save a view',
  description:
    "Save a where on a table's rows as a view. route_create pushes the rows it matches into other tables.",
  capability: 'write',

  input: service.schemas.create.omit({ filters: true, summary: true }).extend({
    name: z.string().min(1).max(200).describe('What to call it'),
    where: where
      .omit({ table: true, sort: true })
      .optional()
      .describe("Which of the table's rows it matches")
  }),

  async execute(db, scope, { table, name, where }) {
    const { table: _table, ...filters } = z.encode(toolbar.rows, {
      ...where,
      table
    }) as Record<string, string>;
    const view = service.create(db, scope, { table, name, filters });

    return summary(view);
  }
});

const remove = defineTool({
  name: 'view_delete',
  title: 'Delete a view',
  description:
    'Delete a view by its ID, and with it its routes. Rows they already pushed stay where they are.',
  capability: 'write',

  input: z.object({ id: ref.view }),

  async execute(db, scope, { id }) {
    service.remove(db, id, scope);

    return { id, deleted: true };
  }
});

export default [list, create, remove];
