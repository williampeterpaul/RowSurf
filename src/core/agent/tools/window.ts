import { z } from 'zod';

import { BadRequest } from '@/core/errors';
import { query } from '@/core/query/rows';
import { rows as where, toolbar } from '@/core/query/where';
import { publish } from '@/core/realtime';
import { fields } from '@/core/records/fields';
import { page } from '@/shared/schema';
import service from '@/core/services/rows';
import tablesService from '@/core/services/tables';
import { window } from '@/core/window';
import { summary } from './rows';
import { defineTool } from './types';

const get = defineTool({
  name: 'window_get',
  title: 'Get the open table',
  description:
    "Get what the user sees: the table they have open, or had open last, the filters and sort they've set on it, in the form row_list takes, and the rows they've selected, each as row_list gives it. selected.count is how many they've selected.",
  capability: 'read',

  input: page(20),

  async execute(db, scope, input) {
    const where = window.filters.get(scope.workspace);

    if (!where) throw new BadRequest('No table is open');

    const table = tablesService.get(db, where.table, scope);
    const { data, count } = service.list(db, scope, {
      ...input,
      table: table.id,
      sort: where.sort,
      items: window.items,
      take: input.take ?? 20
    });
    const columns = fields.columns(db, table.id);

    return {
      table: { id: table.id, name: table.name },
      where,
      selected: { count, rows: data.map((row) => summary(row, columns)) }
    };
  }
});

const open = defineTool({
  name: 'window_open',
  title: 'Open a table',
  description:
    "Open a table in the user's window with these filters and sort, in place of what they're looking at, so do it when they ask to see something. What you leave out is cleared: to change the table they have open, pass the where window_get gives with the change. count is how many rows it shows.",
  capability: 'read',

  input: where.omit({ dateAdded: true }),

  async execute(db, scope, input) {
    tablesService.get(db, input.table, scope);
    query.verify(db, scope, input, input.table);

    publish(
      scope.workspace,
      'window',
      z.encode(toolbar.rows, input) as Record<string, string>
    );

    return { count: query.count(db, scope, input) };
  }
});

export default [get, open];
