import { sql } from 'drizzle-orm';
import { index, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

import { id, timestamps } from './columns';
import { workspace } from './workspace';

export type Status =
  | 'queued'
  | 'processing'
  | 'success'
  | 'error'
  | 'cancelled';

export const job = sqliteTable(
  'job',
  {
    id: id(),
    name: text('name'),
    type: text('type').notNull(),
    group: text('group'),
    status: text('status').$type<Status>().notNull().default('queued'),
    stage: text('stage'),
    errors: text('errors', { mode: 'json' }).$type<{
      message: string;
    } | null>(),
    input: text('input', { mode: 'json' }).$type<Record<
      string,
      unknown
    > | null>(),
    output: text('output', { mode: 'json' }).$type<Record<
      string,
      unknown
    > | null>(),
    workspaceId: text('workspaceId')
      .notNull()
      .references(() => workspace.id, { onDelete: 'cascade' }),
    ...timestamps()
  },
  (t) => [
    index('IDX_JOB_GROUP').on(t.group),
    uniqueIndex('UQ_JOB_FIELDS_OPEN')
      .on(t.group)
      .where(sql`"type" = 'fields' AND "status" IN ('queued', 'processing')`),
    index('IDX_JOB_WORKSPACE_CREATED').on(t.workspaceId, t.createdAt),
    index('IDX_JOB_STATUS_UPDATED').on(t.status, t.updatedAt)
  ]
);

type Job = typeof job.$inferSelect;

export default Job;
