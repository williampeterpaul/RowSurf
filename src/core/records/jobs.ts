import { and, eq, inArray, sql } from 'drizzle-orm';

import { sqlList, type Database } from '@/core/database';
import { group, statuses } from '@/shared/jobs';
import { job, type default as Job } from '@/shared/entities/job';
import type Table from '@/shared/entities/table';
import type Workspace from '@/shared/entities/workspace';
import type { Scope } from '@/core/scope';

/** The group's open job. */
const open = (db: Database, key: string): Job | null =>
  db
    .select()
    .from(job)
    .where(and(eq(job.group, key), inArray(job.status, [...statuses.open])))
    .get() ?? null;

/** The groups of the open jobs of a type. */
const groups = (db: Database, type: Job['type']): string[] =>
  db
    .select({ group: job.group })
    .from(job)
    .where(and(eq(job.type, type), inArray(job.status, [...statuses.open])))
    .all()
    .flatMap((row) => (row.group ? [row.group] : []));

const ensure = (
  db: Database,
  scope: Scope,
  data: Pick<Job, 'name' | 'type' | 'group'>
): { job: Job; created: boolean } => {
  const entity = data.group ? open(db, data.group) : null;

  if (entity) return { job: entity, created: false };

  return {
    job: db
      .insert(job)
      .values({ ...data, workspaceId: scope.workspace })
      .returning()
      .get(),
    created: true
  };
};

/** Moves a queued job to processing; whether it was the one to. */
const start = (db: Database, id: string): boolean =>
  db
    .update(job)
    .set({ status: 'processing' })
    .where(and(eq(job.id, id), eq(job.status, 'queued')))
    .run().changes > 0;

const stage = (db: Database, id: string, value: string): boolean =>
  db
    .update(job)
    .set({ stage: value })
    .where(and(eq(job.id, id), eq(job.status, 'processing')))
    .run().changes > 0;

/** Ends the job as a success once no row of the table has a cell still to run; whether this ended it. */
const settle = (db: Database, id: string, table: Table['id']): boolean =>
  db.all<{ id: string }>(sql`
    UPDATE "job" SET "status" = 'success', "updatedAt" = CURRENT_TIMESTAMP
    WHERE "id" = ${id} AND "status" NOT IN (${sqlList(statuses.complete)})
      AND NOT EXISTS (
        SELECT 1 FROM "cell"
        -- The states as IDX_CELL_GROUP spells them, so SQLite reads it, not every cell.
        WHERE "group" = ${group.fields(
          table
        )} AND "state" IN ('queued', 'reserved', 'running')
      )
    RETURNING "id"`).length > 0;

/** Cancels the groups' open jobs; the ones it cancelled, with their workspace. */
const cancel = (
  db: Database,
  keys: string[]
): Array<{ id: Job['id']; workspace: Workspace['id'] }> =>
  db.all<{ id: Job['id']; workspace: Workspace['id'] }>(sql`
    UPDATE "job" SET "status" = 'cancelled', "updatedAt" = CURRENT_TIMESTAMP
    WHERE "group" IN (${sqlList(keys)}) AND "status" NOT IN (${sqlList(
    statuses.complete
  )})
    RETURNING "id", "workspaceId" AS "workspace"`);

export const jobs = {
  open,
  groups,
  ensure,
  start,
  stage,
  settle,
  cancel
};
