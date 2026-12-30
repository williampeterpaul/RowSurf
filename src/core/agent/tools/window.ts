import { BadRequest } from '@/core/errors';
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

export default [get];
