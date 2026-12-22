import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import { datetime, id, now, timestamps } from './columns';
import { table } from './table';
import { workspace } from './workspace';

export const view = sqliteTable(
  'view',
  {
    id: id(),
    name: text('name').notNull(),
    filters: text('filters', { mode: 'json' })
      .$type<Record<string, string>>()
      .notNull()
      .default({}),
    position: integer('position').notNull().default(0),
    filterAt: datetime('filterAt').notNull().default(now()),
    tableId: text('tableId')
      .notNull()
      .references(() => table.id, { onDelete: 'cascade' }),
    workspaceId: text('workspaceId')
      .notNull()
      .references(() => workspace.id, { onDelete: 'cascade' }),
    ...timestamps()
  },
  (t) => [index('IDX_VIEW_TABLE').on(t.tableId)]
);

type View = typeof view.$inferSelect;

export default View;
