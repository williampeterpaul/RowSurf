import { and, eq } from 'drizzle-orm';
import { z } from 'zod';

import type { Database } from '@/core/database';
import { query } from '@/core/query/rows';
import { publish } from '@/core/realtime';
import { routes } from '@/core/routes';
import type { Scope } from '@/core/scope';
import { route as routeTable } from '@/shared/entities/route';
import type Table from '@/shared/entities/table';
import {
  view as viewTable,
  type default as View
} from '@/shared/entities/view';
import { BadRequest, NotFound, Unprocessable } from '@/core/errors';
import { formatIssues, ref } from '@/shared/schema';

import tablesService from './tables';

type Link = { id: View['id']; destination: Table['id'] };

const create = (
  db: Database,
  scope: Scope,
  { id, destination }: Link
): void => {
  const entity = db
    .select()
    .from(viewTable)
    .where(
      and(eq(viewTable.id, id), eq(viewTable.workspaceId, scope.workspace))
    )
    .get();

  if (!entity) throw new NotFound('View', id);

  if (destination === entity.tableId)
    throw new BadRequest('A view cannot push into its own table');

  tablesService.get(db, destination, scope);

  const result = routes.parse(entity);

  if (!result.success) throw new Unprocessable(formatIssues(result.error));

  query.verify(db, scope, result.data, entity.tableId);

  db.insert(routeTable)
    .values({ viewId: id, destinationId: destination })
    .onConflictDoNothing()
    .run();

  // A view lists the tables it pushes to.
  publish(scope.workspace, 'view');
};

const remove = (
  db: Database,
  scope: Scope,
  { id, destination }: Link
): void => {
  const entity = db
    .select({ id: viewTable.id })
    .from(viewTable)
    .where(
      and(eq(viewTable.id, id), eq(viewTable.workspaceId, scope.workspace))
    )
    .get();

  if (!entity) throw new NotFound('View', id);

  db.delete(routeTable)
    .where(
      and(eq(routeTable.viewId, id), eq(routeTable.destinationId, destination))
    )
    .run();

  publish(scope.workspace, 'view');
};

const id = ref.view.describe('The view to push, by its ID from view_list');

const destination = ref.table.describe(
  'The table to push into, by its ID from table_list'
);

const schemas = {
  create: z.object({ id, destination }),
  remove: z.object({ id, destination })
};

const service = {
  schemas,
  create,
  remove
};

export default service;
