import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { Connection } from '@/core/database';
import { openDb } from '@/core/testing/db';
import { job as jobTable } from '@/shared/entities/job';

import { jobs } from './jobs';

let db: Connection;

const scope = { workspace: 'w1' };

const createJob = (group = 'target:1', name = 'Tracking Max') =>
  jobs.ensure(db, scope, { name, type: 'fields', group });

const read = (id: string) =>
  db.select().from(jobTable).where(eq(jobTable.id, id)).get()!;

beforeEach(() => {
  db = openDb();
});

afterEach(() => {
  db.$client.close();
});

describe('jobs', () => {
  it('starts queued and reuses an existing open job for the same group', () => {
    const first = createJob();
    const second = createJob();

    expect(first.created).toBe(true);
    expect(second.created).toBe(false);
    expect(second.job.id).toBe(first.job.id);
    expect(read(first.job.id)).toMatchObject({
      status: 'queued',
      name: 'Tracking Max',
      type: 'fields',
      group: 'target:1',
      workspaceId: 'w1'
    });
    expect(jobs.open(db, 'target:1')?.id).toBe(first.job.id);
  });

  it('starts only out of queued, and records stage only while processing', () => {
    const { job } = createJob();

    expect(jobs.stage(db, job.id, 'profile')).toBe(false);
    expect(read(job.id).stage).toBeNull();

    expect(jobs.start(db, job.id)).toBe(true);
    expect(read(job.id).status).toBe('processing');
    expect(jobs.start(db, job.id)).toBe(false);

    expect(jobs.stage(db, job.id, 'profile')).toBe(true);
    expect(read(job.id).stage).toBe('profile');

    jobs.cancel(db, ['target:1']);
    expect(jobs.start(db, job.id)).toBe(false);
    expect(jobs.stage(db, job.id, 'feed')).toBe(false);
    expect(read(job.id).status).toBe('cancelled');
    expect(read(job.id).stage).toBe('profile');
  });

  it('cancels the open jobs of a group, and nothing finished or elsewhere', () => {
    const queued = db
      .insert(jobTable)
      .values({
        name: 'Queued',
        type: 'fields',
        group: 'target:1',
        workspaceId: 'w1'
      })
      .returning()
      .get();
    const running = db
      .insert(jobTable)
      .values({
        name: 'Running',
        type: 'import',
        group: 'target:1',
        status: 'processing',
        workspaceId: 'w1'
      })
      .returning()
      .get();
    const complete = db
      .insert(jobTable)
      .values({
        name: 'Done',
        type: 'fields',
        group: 'target:1',
        status: 'success',
        workspaceId: 'w1'
      })
      .returning()
      .get();
    const other = createJob('target:2', 'Tracking Ada').job;

    const list = jobs.cancel(db, ['target:1']);

    expect(list.sort((a, b) => a.id.localeCompare(b.id))).toEqual([
      { id: queued.id, workspace: 'w1' },
      { id: running.id, workspace: 'w1' }
    ]);
    expect(read(queued.id).status).toBe('cancelled');
    expect(read(running.id).status).toBe('cancelled');
    expect(read(complete.id).status).toBe('success');
    expect(read(other.id).status).toBe('queued');
  });
});
