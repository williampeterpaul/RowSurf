import { index, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

import { id, timestamps } from './columns';
import { table } from './table';
import { view } from './view';

export const route = sqliteTable(
  'route',
  {
    id: id(),
    viewId: text('viewId')
      .notNull()
      .references(() => view.id, { onDelete: 'cascade' }),
    destinationId: text('destinationId')
      .notNull()
      .references(() => table.id, { onDelete: 'cascade' }),
    ...timestamps()
  },
  (t) => [
    uniqueIndex('UQ_ROUTE_DESTINATION').on(t.viewId, t.destinationId),
    index('IDX_ROUTE_DESTINATION').on(t.destinationId)
  ]
);

type Route = typeof route.$inferSelect;

export default Route;
