import { z } from 'zod';

import type Job from '@/shared/entities/job';
import { ref } from '@/shared/schema';
import service from '@/core/services/jobs';
import { defineTool } from './types';

const summary = (job: Job) => ({
  id: job.id,
  name: job.name,
  type: job.type,
  status: job.status,
  stage: job.stage,
  error: job.errors?.message,
  createdAt: job.createdAt,
  updatedAt: job.updatedAt
});

const list = defineTool({
  name: 'job_list',
  title: 'List jobs',
  description:
    "List the workspace's background jobs, newest first, each with its status and current stage.",
  capability: 'read',

  input: service.schemas.list,

  async execute(db, scope, input) {
    const { data, count } = service.list(db, scope, {
      ...input,
      take: input.take ?? 20
    });

    return { count, jobs: data.map(summary) };
  }
});

const get = defineTool({
  name: 'job_get',
  title: 'Get a job',
  description:
    'Get one background job by its ID: its status, current stage, any error, and its output once it has finished.',
  capability: 'read',

  input: z.object({ id: ref.job }),

  async execute(db, scope, { id }) {
    const job = service.get(db, id, scope);

    return { ...summary(job), output: job.output };
  }
});

const cancel = defineTool({
  name: 'job_cancel',
  title: 'Cancel a job',
  description:
    "Cancel a queued or running background job by its ID, and with it every other open job in its group, such as the other column runs on that table. Cells a column run hadn't finished go back to empty, or keep their old value marked stale; values it already wrote stay.",
  capability: 'write',

  input: z.object({ id: ref.job }),

  async execute(db, scope, { id }) {
    service.remove(db, id, scope);

    return { id, cancelled: true };
  }
});

export default [list, get, cancel];
