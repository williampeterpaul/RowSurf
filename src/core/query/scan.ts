import { Worker } from 'worker_threads';

import { config } from '@/core/config';
import { log } from '@/shared/log';

import file from './scan.worker?modulePath';

type Job = {
  sql: string;
  parameters: unknown[];
  /** Whether to send the first screen of ids before the scan ends. */
  early: boolean;
  send: (ids: Int32Array, final: boolean) => void;
};

// The id of the job the worker stops at its next check.
const signal = new Int32Array(new SharedArrayBuffer(4));
// Each owner's next job, oldest owner first.
const queue = new Map<object, Job>();

let worker: Worker | undefined;
let job: (Job & { id: number; owner: object }) | undefined;
let count = 0;

const create = (): Worker => {
  const thread = new Worker(file, {
    workerData: { file: config.database, signal }
  });

  thread.on('message', ({ id, ids, final, error }) => {
    const task = job;

    if (!task || id !== task.id) return;

    if (error) log.error('scan failed', error, { sql: task.sql });
    if (ids) task.send(ids, final);
    if (final || !ids) {
      job = undefined;
      runJob();
    }
  });
  thread.on('error', (error) => {
    log.error('scan worker stopped', error);
    worker = undefined;
    job?.send(new Int32Array(0), true);
    job = undefined;
    runJob();
  });

  return thread;
};

const runJob = () => {
  const [entry] = queue;

  if (job || !entry) return;

  const [owner, request] = entry;

  queue.delete(owner);
  job = { ...request, id: ++count, owner };
  (worker ??= create()).postMessage({
    id: job.id,
    sql: job.sql,
    parameters: job.parameters,
    early: job.early
  });
};

/**
 * Reads the row ids a query selects, in order, on a worker with a read connection of its own, so a scan
 * never holds up the server. One job runs at a time; an owner's next replaces the one it has waiting.
 */
const run = (owner: object, request: Job): void => {
  queue.set(owner, request);
  runJob();
};

/** Starts the worker ahead of the first job, which would otherwise wait for it and its connection. */
const start = (): void => {
  worker ??= create();
};

/** Drops the owner's waiting job, and stops its running one at the scan's next check. */
const stop = (owner: object): void => {
  queue.delete(owner);

  if (job?.owner === owner) Atomics.store(signal, 0, job.id);
};

export const scan = { run, start, stop };
