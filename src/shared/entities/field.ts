import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import { id, timestamps } from './columns';
import { table } from './table';
import { workspace } from './workspace';

type Type =
  | 'static'
  | 'research'
  | 'property'
  | 'decision'
  | 'completion'
  | 'formula'
  | 'enrichment_treg'
  | 'enrichment_deepline'
  | 'enrichment_findymail'
  | 'enrichment_millionverifier'
  | 'enrichment_neverbounce'
  | 'enrichment_bounceban'
  | 'enrichment_leadmagic'
  | 'enrichment_prospeo'
  | 'enrichment_blitz'
  | 'enrichment_icypeas'
  | 'enrichment_harvest'
  | 'enrichment_serper'
  | 'action_webhook'
  | 'action_http'
  | 'action_instantly'
  | 'action_smartlead'
  | 'action_heyreach'
  | 'action_hubspot'
  | 'action_lemlist'
  | 'action_plusvibe';

type Control = 'text' | 'number' | 'boolean' | 'select' | 'object' | 'json';

export type Script = { prompt?: string; code: string; hash?: string };

export const field = sqliteTable(
  'field',
  {
    id: id(),
    name: text('name').notNull(),
    type: text('type').$type<Type>().notNull(),
    control: text('control').$type<Control>().notNull(),
    metadata: text('metadata', { mode: 'json' })
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    condition: text('condition', { mode: 'json' }).$type<Script | null>(),
    runnable: integer('runnable', { mode: 'boolean' }).notNull().default(false),
    position: integer('position').notNull().default(0),
    workspaceId: text('workspaceId')
      .notNull()
      .references(() => workspace.id, { onDelete: 'cascade' }),
    tableId: text('tableId')
      .notNull()
      .references(() => table.id, { onDelete: 'cascade' }),
    ...timestamps(),
    version: integer('version').notNull().default(1)
  },
  (t) => [index('IDX_FIELD_TABLE_POSITION').on(t.tableId, t.position)]
);

type Field = typeof field.$inferSelect;

export default Field;
