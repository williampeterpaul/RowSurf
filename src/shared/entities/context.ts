import { sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

import { id, timestamps } from './columns';
import { workspace } from './workspace';

export const context = sqliteTable(
  'context',
  {
    id: id(),
    metadata: text('metadata', { mode: 'json' })
      .$type<Record<string, { name: string; value: string; avatar?: string }>>()
      .notNull()
      .default({}),
    workspaceId: text('workspaceId')
      .notNull()
      .references(() => workspace.id, { onDelete: 'cascade' }),
    ...timestamps()
  },
  (t) => [uniqueIndex('IDX_CONTEXT_WORKSPACE').on(t.workspaceId)]
);

type Context = typeof context.$inferSelect;

export default Context;
