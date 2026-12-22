import { index, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import { id, timestamps } from './columns';
import { workspace } from './workspace';

export const item = sqliteTable(
  'item',
  {
    id: id(),
    workspaceId: text('workspaceId')
      .notNull()
      .references(() => workspace.id, { onDelete: 'cascade' }),
    ...timestamps()
  },
  (t) => [index('IDX_ITEM_WORKSPACE_CREATED').on(t.workspaceId, t.createdAt)]
);

type Item = typeof item.$inferSelect;

export default Item;
