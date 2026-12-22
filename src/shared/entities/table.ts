import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import { id, timestamps } from './columns';
import { folder } from './folder';
import { workspace } from './workspace';

export const table = sqliteTable(
  'table',
  {
    id: id(),
    name: text('name').notNull().default('Untitled table'),
    auto: text('auto', { mode: 'json' })
      .$type<string[]>()
      .notNull()
      .default([]),
    position: integer('position').notNull().default(0),
    folderId: text('folderId').references(() => folder.id, {
      onDelete: 'set null'
    }),
    workspaceId: text('workspaceId')
      .notNull()
      .references(() => workspace.id, { onDelete: 'cascade' }),
    ...timestamps()
  },
  (t) => [index('IDX_TABLE_WORKSPACE').on(t.workspaceId)]
);

type Table = typeof table.$inferSelect;

export default Table;
