import service from '@/core/services/routes';
import { defineTool } from './types';

const create = defineTool({
  name: 'route_create',
  title: 'Push a view into a table',
  description:
    "Push the rows a view matches into another table: when they reach the view's table, after its auto columns finish, so where can read their values; when a column run on that table ends; and when a value is typed into its columns, by hand or with cell_update. Rows already in the table go only once a column the view's where reads finishes for them again. It skips rows the destination holds. Those it adds bring their values as they are then into columns of the same name, as row_link does, and the destination's auto columns run on them. A table's views push in order, newest last, so a later one whose rules leave out rows in an earlier one's destination skips the rows that one took. Deleting a column the view's where reads stops it pushing.",
  capability: 'write',

  input: service.schemas.create,

  async execute(db, scope, { id, destination }) {
    service.create(db, scope, { id, destination });

    return { id, destination };
  }
});

const remove = defineTool({
  name: 'route_delete',
  title: 'Stop pushing a view into a table',
  description:
    'Stop a view pushing into a table. Rows it already pushed stay there.',
  capability: 'write',

  input: service.schemas.remove,

  async execute(db, scope, input) {
    service.remove(db, scope, input);

    return { ...input, deleted: true };
  }
});

export default [create, remove];
