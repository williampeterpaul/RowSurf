import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';

import type { Database } from '@/core/database';
import { statuses } from '@/shared/jobs';
import { job, type default as Job } from '@/shared/entities/job';
import type { Scope } from '@/core/scope';
import { page } from '@/shared/schema';
import { engine } from '@/core/engine';
import { NotFound } from '@/core/errors';
import { publish } from '@/core/realtime';
import { cells } from '@/core/records/cells';
import { jobs } from '@/core/records/jobs';

interface ListOpts {
  take?: number;
  skip?: number;
  status?: Job['status'][];
  group?: string;
}

const list = (
  db: Database,
  scope: Scope,
  opts: ListOpts = {}
): { data: Job[]; count: number } => {
  const condition = and(
    eq(job.workspaceId, scope.workspace),
    opts.group ? eq(job.group, opts.group) : undefined,
    opts.status && inArray(job.status, opts.status)
  );
  const query = db
    .select()
    .from(job)
    .where(condition)
    .orderBy(desc(job.updatedAt), desc(job.id));

  if (opts.take !== undefined) query.limit(opts.take);
  if (opts.skip) query.offset(opts.skip);

  const data = query.all();
  const count =
    opts.take !== undefined || opts.skip
      ? db
          .select({ count: sql<number>`COUNT(*)` })
          .from(job)
          .where(condition)
          .get()!.count
      : data.length;

  return { data, count };
};

const get = (db: Database, id: Job['id'], scope: Scope): Job => {
  const entity = db
    .select()
    .from(job)
    .where(and(eq(job.id, id), eq(job.workspaceId, scope.workspace)))
    .get();

  if (!entity) throw new NotFound('Job', id);

  return entity;
};

const remove = (db: Database, id: Job['id'], scope: Scope): void => {
  const entity = get(db, id, scope);

  if (entity.group) cancel(db, [entity.group]);
};

/**
 * Cancels the groups' open jobs and stops their runs, telling each job's workspace, and
 * undoes what they left behind, whether or not a job was still open.
 */
const cancel = (db: Database, groups: string[]): void => {
  const rows = jobs.cancel(db, groups);

  for (const { workspace } of rows) publish(workspace, 'job');

  for (const key of groups)
    if (key.startsWith('fields-')) cells.unqueue(db, key.slice(7));

  engine.cancel(groups);
};

const schemas = {
  list: page(20).extend({
    status: z
      .array(z.enum(statuses.all))
      .optional()
      .describe('Only the jobs in these states'),
    group: z
      .string()
      .max(64)
      .optional()
      .describe(
        'Only the jobs started under this group, as the tool that started them returned it'
      )
  })
};

const service = {
  schemas,
  list,
  get,
  remove,
  cancel
};

export default service;
