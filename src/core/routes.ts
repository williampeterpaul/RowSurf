import { asc, eq, inArray } from 'drizzle-orm';

import type { Database } from '@/core/database';
import { values } from '@/core/fields/propagate';
import { queue } from '@/core/fields/queue';
import { query } from '@/core/query/rows';
import { toolbar } from '@/core/query/where';
import { publish } from '@/core/realtime';
import { cells } from '@/core/records/cells';
import { fields } from '@/core/records/fields';
import { rows, type Values } from '@/core/records/rows';
import type { Scope } from '@/core/scope';
import type Field from '@/shared/entities/field';
import type Item from '@/shared/entities/item';
import {
  route as routeTable,
  type default as Route
} from '@/shared/entities/route';
import {
  table as tableEntity,
  type default as Table
} from '@/shared/entities/table';
import {
  view as viewTable,
  type default as View
} from '@/shared/entities/view';
import type Workspace from '@/shared/entities/workspace';
import { clipboard } from '@/shared/fields/clipboard';
import { types } from '@/shared/fields/types';
import { log } from '@/shared/log';
import { columns } from '@/shared/registries/filters/columns';
import { members } from '@/shared/rules/match';
import { selection } from '@/shared/selection';

/** The params `toolbar.rows` reads that a route matches rows by. */
const keys = new Set(['query', 'dateAdded', 'rules']);

const filters = (value: View['filters']): View['filters'] =>
  Object.fromEntries(
    Object.entries(value).filter(([param]) => keys.has(param))
  );

const parse = (entity: Pick<View, 'filters' | 'tableId'>) =>
  toolbar.rows.safeParse({
    ...filters(entity.filters),
    table: entity.tableId
  });

/** The rows that reached the route's table since it was made and match its view, and its destination doesn't hold. */
const matches = (
  db: Database,
  scope: Scope,
  entry: { route: Route; view: View },
  items: Item['id'][]
): Item['id'][] => {
  const result = parse(entry.view);

  if (!result.success) {
    log.error('route filters unreadable', result.error, {
      route: entry.route.id
    });

    return [];
  }

  return query.ids(db, scope, {
    ...result.data,
    exclude: entry.route.destinationId,
    route: entry.route.id,
    items,
    take: selection.max
  });
};

/** Sends what each route from the table matches of `items` into its destination, in its views' order; returns tables whose auto columns were queued. */
const push = (
  db: Database,
  origin: Table['id'],
  items: Item['id'][]
): Table['id'][] => {
  const entries = db
    .select({ route: routeTable, view: viewTable })
    .from(routeTable)
    .innerJoin(viewTable, eq(routeTable.viewId, viewTable.id))
    .innerJoin(tableEntity, eq(routeTable.destinationId, tableEntity.id))
    .where(eq(viewTable.tableId, origin))
    .orderBy(
      asc(viewTable.position),
      asc(viewTable.createdAt),
      asc(routeTable.createdAt),
      asc(routeTable.id)
    )
    .all();

  return entries.flatMap((entry) => {
    const scope: Scope = { workspace: entry.view.workspaceId };

    return add(
      db,
      scope,
      entry.route.destinationId,
      matches(db, scope, entry, items),
      { origin }
    );
  });
};

/** Puts items into a table, with `data` in its columns or a copy of their values in `origin`'s columns of the same name, and works out the columns it computes on the rows it gained; returns tables whose auto columns were queued. */
const add = (
  db: Database,
  scope: Scope,
  table: Table['id'],
  items: Item['id'][],
  { data, origin }: { data?: Values; origin?: Table['id'] } = {}
): Table['id'][] => {
  const batch = rows.add(db, scope.workspace, table, items, data);

  if (!batch.length) return [];

  const sources = origin ? fields.columns(db, origin) : [];

  for (const column of fields.columns(db, table)) {
    const { compute, editable } = types[column.type];
    const source = sources.find(
      ({ name }) => name.toLowerCase() === column.name.toLowerCase()
    );

    if (compute) values.fill(db, column, batch);
    else if (source && editable) {
      const changes = rows.write(
        db,
        column,
        rows.values(db, source, batch).map(({ item, value }) => ({
          item,
          value: clipboard.read(column, clipboard.text(value) ?? '') ?? null
        }))
      );

      if (column.runnable) cells.finish(db, column.id, changes);
    }
  }

  publish(scope.workspace, 'row', { id: table });

  const tables = queue.auto(db, scope, table, batch) ? [table] : [];

  return [...tables, ...settle(db, table, batch)];
};

/** Sends `items` down the table's routes, but for those with a cell still to run in its columns; returns tables whose auto columns were queued. */
const settle = (
  db: Database,
  table: Table['id'],
  items: Item['id'][]
): Table['id'][] => {
  const lookup = new Set(cells.open(db, table, items));
  const selection = items.filter((item) => !lookup.has(item));

  return selection.length ? push(db, table, selection) : [];
};

/** Deletes the routes that filter by any of the columns, so losing one can't widen them. */
const detach = (
  db: Database,
  workspace: Workspace['id'],
  ids: Field['id'][]
): void => {
  const paths = ids.map(columns.path);
  const entries = db
    .select({ id: routeTable.id, view: viewTable })
    .from(routeTable)
    .innerJoin(viewTable, eq(routeTable.viewId, viewTable.id))
    .where(eq(viewTable.workspaceId, workspace))
    .all();
  const removals = entries
    .filter((entry) => {
      const result = parse(entry.view);

      return (
        result.success &&
        members(result.data.rules).some((member) => paths.includes(member))
      );
    })
    .map(({ id }) => id);

  if (removals.length)
    db.delete(routeTable).where(inArray(routeTable.id, removals)).run();
};

export const routes = { filters, parse, settle, push, add, detach };
