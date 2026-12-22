import { z } from 'zod';

import type Table from '@/shared/entities/table';
import { ref } from '@/shared/schema';
import service from '@/core/services/tables';
import { defineTool } from './types';

const summary = (table: Table) => ({
  id: table.id,
  name: table.name,
  auto: table.auto,
  createdAt: table.createdAt
});

const list = defineTool({
  name: 'table_list',
  title: 'List tables',
  description: "List the workspace's tables, oldest first.",
  capability: 'read',

  input: service.schemas.list,

  async execute(db, scope, input) {
    const { data, count } = service.list(db, scope, {
      ...input,
      take: input.take ?? 100
    });

    return { count, tables: data.map(summary) };
  }
});

const create = defineTool({
  name: 'table_create',
  title: 'Make a table',
  description:
    'Make a table. It starts with a Manual text column, Name. Add rows with row_create, or push them in from another table with route_create.',
  capability: 'write',

  input: service.schemas.create,

  async execute(db, scope, input) {
    return summary(service.create(db, scope, input));
  }
});

const update = defineTool({
  name: 'table_update',
  title: 'Change a table',
  description: 'Rename a table, or set the columns it runs on new rows.',
  capability: 'write',

  input: service.schemas.update,

  async execute(db, scope, input) {
    return summary(service.update(db, scope, input));
  }
});

const remove = defineTool({
  name: 'table_delete',
  title: 'Delete a table',
  description:
    'Delete a table by its ID, with its columns and rows: a row no other table holds is deleted with its cells.',
  capability: 'destructive',

  input: z.object({ id: ref.table }),

  async preview(db, scope, { id }) {
    return { target: summary(service.get(db, id, scope)) };
  },

  async execute(db, scope, { id }) {
    service.remove(db, id, scope);

    return { id, deleted: true };
  }
});

export default [list, create, update, remove];
