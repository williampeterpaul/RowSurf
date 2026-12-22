import { sql } from 'drizzle-orm';
import { sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

import { datetime, id, timestamps } from './columns';

/** How hard a key is used: calls at once and, where they are set, calls and tokens a minute. */
export type Limits = { concurrent: number; rpm?: number; tpm?: number };

/** A header a connection sends with every call. */
export type Header = { key: string; value: string };

export const integration = sqliteTable(
  'integration',
  {
    id: id(),
    name: text('name').notNull(),
    provider: text('provider').notNull(),
    token: text('token'),
    headers: text('headers'),
    endpoint: text('endpoint'),
    limits: text('limits', { mode: 'json' }).$type<Limits>().notNull(),
    errorMessage: text('errorMessage'),
    accessedAt: datetime('accessedAt'),
    ...timestamps()
  },
  (t) => [
    uniqueIndex('UQ_INTEGRATION_PROVIDER_KEY')
      .on(t.provider)
      .where(sql`"provider" IN ('OpenAI', 'TypeSafe')`)
  ]
);

type Integration = Omit<
  typeof integration.$inferSelect,
  'token' | 'headers'
> & {
  token?: string | null;
  headers?: Header[] | null;
};

export default Integration;
