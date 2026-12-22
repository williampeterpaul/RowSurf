import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import { id, timestamps } from './columns';
import { workspace } from './workspace';

export const folder = sqliteTable(
  'folder',
  {
    id: id(),
    name: text('name').notNull().default('Untitled folder'),
    position: integer('position').notNull().default(0),
    workspaceId: text('workspaceId')
      .notNull()
      .references(() => workspace.id, { onDelete: 'cascade' }),
    ...timestamps()
  },
  (t) => [index('IDX_FOLDER_WORKSPACE').on(t.workspaceId)]
);

type Folder = typeof folder.$inferSelect;

export default Folder;
