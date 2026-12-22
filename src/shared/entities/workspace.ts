import { sqliteTable, text } from 'drizzle-orm/sqlite-core';

import { timestamps } from './columns';

export const workspace = sqliteTable('workspace', {
  id: text('id').primaryKey(),
  name: text('name'),
  avatar: text('avatar'),
  ...timestamps()
});

type Workspace = typeof workspace.$inferSelect;

export default Workspace;
