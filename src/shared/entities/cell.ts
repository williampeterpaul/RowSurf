import { sql } from 'drizzle-orm';
import { index, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

import { id, timestamps } from './columns';
import { field } from './field';
import { item } from './item';

export type State =
  | 'queued'
  | 'reserved'
  | 'running'
  | 'done'
  | 'skipped'
  | 'error'
  | 'stale';

export type Scalar = string | number | boolean | null;

export type Value = Scalar | Record<string, Scalar>;

export type Metadata = {
  reasoning?: string;
  confidence?: number;
  steps?: { tool: string; input: unknown; error?: string }[];
  response?: string;
};

export const cell = sqliteTable(
  'cell',
  {
    id: id(),
    state: text('state').$type<State>().notNull(),
    metadata: text('metadata', { mode: 'json' }).$type<Metadata | null>(),
    error: text('error'),
    hash: text('hash'),
    group: text('group'),
    itemId: text('itemId')
      .notNull()
      .references(() => item.id, { onDelete: 'cascade' }),
    fieldId: text('fieldId')
      .notNull()
      .references(() => field.id, { onDelete: 'cascade' }),
    ...timestamps()
  },
  (t) => [
    uniqueIndex('UQ_CELL_ITEM_FIELD').on(t.itemId, t.fieldId),
    index('IDX_CELL_FIELD_STATE').on(t.fieldId, t.state),
    index('IDX_CELL_GROUP')
      .on(t.group)
      .where(sql`"state" IN ('queued', 'reserved', 'running')`),
    index('IDX_CELL_HASH').on(t.hash)
  ]
);

type Cell = typeof cell.$inferSelect;

export default Cell;
