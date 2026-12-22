import { and, asc, eq, max, or, sql } from 'drizzle-orm';
import { z } from 'zod';

import type { Database } from '@/core/database';
import { query } from '@/core/query/rows';
import { publish } from '@/core/realtime';
import { toolbar } from '@/core/query/where';
import { routes } from '@/core/routes';
import type { Scope } from '@/core/scope';
import { route } from '@/shared/entities/route';
import type Table from '@/shared/entities/table';
import { view, type default as View } from '@/shared/entities/view';
import { NotFound, Unprocessable } from '@/core/errors';
import { formatIssues, ref } from '@/shared/schema';
import { filterNullish, pick } from '@/shared/util';

import tablesService from './tables';

interface ListOpts {
  table: Table['id'];
}

type Create = {
  table: Table['id'];
  name?: string;
  filters?: Record<string, string>;
  summary?: string[];
};

type Update = Pick<View, 'id'> &
  Partial<Pick<View, 'name' | 'filters'>> & { move?: number };

export type ViewListed = View & { table: Table; destinations: Table[] };

const relations = {
  table: true as const,
  routes: {
    orderBy: [asc(route.createdAt), asc(route.id)],
    with: { destination: true as const }
  }
};

const mapView = ({
  routes: entries,
  ...entity
}: View & {
  table: Table;
  routes: Array<{ destination: Table }>;
}): ViewListed => ({
  ...entity,
  destinations: entries.map(({ destination }) => destination)
});

const verifyFilters = (
  db: Database,
  scope: Scope,
  table: Table['id'],
  filters: Record<string, string>
): void => {
  const result = toolbar.rows.safeParse({ ...filters, table });

  if (!result.success) throw new Unprocessable(formatIssues(result.error));

  query.verify(db, scope, result.data, table);
};

const list = (db: Database, scope: Scope, opts: ListOpts): ViewListed[] =>
  db.query.view
    .findMany({
      where: and(
        eq(view.workspaceId, scope.workspace),
        or(
          eq(view.tableId, opts.table),
          sql`${view.id} IN (SELECT r."viewId" FROM "route" r WHERE r."destinationId" = ${opts.table})`
        )
      ),
      with: relations,
      orderBy: [asc(view.position), asc(view.createdAt), asc(view.id)]
    })
    .sync()
    .map(mapView);

const get = (db: Database, id: View['id'], scope: Scope): ViewListed => {
  const entity = db.query.view
    .findFirst({
      where: and(eq(view.id, id), eq(view.workspaceId, scope.workspace)),
      with: relations
    })
    .sync();

  if (!entity) throw new NotFound('View', id);

  return mapView(entity);
};

const create = (db: Database, scope: Scope, data: Create): ViewListed => {
  const table = tablesService.get(db, data.table, scope);
  const filters = data.filters ?? {};

  verifyFilters(db, scope, table.id, filters);

  const name =
    data.name ?? ((data.summary ?? []).join(' · ').slice(0, 200) || 'All rows');
  const positionMax = db
    .select({ value: max(view.position) })
    .from(view)
    .where(eq(view.tableId, table.id))
    .get();

  const entity = db
    .insert(view)
    .values({
      name,
      filters,
      position: (positionMax?.value ?? -1) + 1,
      tableId: table.id,
      workspaceId: scope.workspace
    })
    .returning()
    .get();

  publish(scope.workspace, 'view');

  return { ...entity, table, destinations: [] };
};

const move = (db: Database, entity: ViewListed, index: number): ViewListed => {
  const order = db
    .select({ id: view.id })
    .from(view)
    .where(eq(view.tableId, entity.tableId))
    .orderBy(asc(view.position), asc(view.createdAt), asc(view.id))
    .all()
    .filter(({ id }) => id !== entity.id);

  order.splice(index, 0, { id: entity.id });

  for (const [position, item] of order.entries())
    db.update(view).set({ position }).where(eq(view.id, item.id)).run();

  return {
    ...entity,
    position: order.findIndex(({ id }) => id === entity.id)
  };
};

const update = (
  db: Database,
  scope: Scope,
  { id, ...data }: Update
): ViewListed => {
  const entity = get(db, id, scope);

  if (data.move !== undefined) {
    const result = move(db, entity, data.move);
    publish(scope.workspace, 'view');
    return result;
  }

  if (data.filters) verifyFilters(db, scope, entity.tableId, data.filters);

  const shouldRefresh =
    data.filters !== undefined &&
    JSON.stringify(Object.entries(routes.filters(data.filters)).sort()) !==
      JSON.stringify(Object.entries(routes.filters(entity.filters)).sort());

  const row = db
    .update(view)
    .set({
      ...filterNullish(pick(data, 'name', 'filters')),
      ...(shouldRefresh && { filterAt: sql`CURRENT_TIMESTAMP` })
    })
    .where(eq(view.id, id))
    .returning()
    .get();

  publish(scope.workspace, 'view');

  return { ...entity, ...row };
};

const remove = (db: Database, id: View['id'], scope: Scope): void => {
  const result = db
    .delete(view)
    .where(and(eq(view.id, id), eq(view.workspaceId, scope.workspace)))
    .run();

  if (!result.changes) throw new NotFound('View', id);

  publish(scope.workspace, 'view');
};

const name = z.string().min(1).max(200).optional().describe('What to call it');

const params = z
  .record(z.string(), z.string())
  .optional()
  .describe('The toolbar params it applies');

const schemas = {
  list: z.object({ table: ref.table }),
  create: z.object({
    table: ref.table,
    name,
    filters: params,
    summary: z
      .array(z.string().max(500))
      .max(50)
      .optional()
      .describe('The filters as the toolbar shows them, to name it from')
  }),
  update: z.object({
    id: ref.view,
    name,
    filters: params,
    move: z
      .number()
      .int()
      .min(0)
      .optional()
      .describe("Where to put it among the table's views, from 0 at the top")
  })
};

const service = {
  schemas,
  list,
  get,
  create,
  update,
  remove
};

export default service;
