import type { Database } from '@/core/database';
import type Integration from '@/shared/entities/integration';
import type Table from '@/shared/entities/table';
import { log } from '@/shared/log';
import { cells } from '@/core/records/cells';
import { jobs } from '@/core/records/jobs';
import { routes } from '@/core/routes';

import { runRequest, type Request } from './cells';
import { dispatch, track } from './dispatch';
import { retryDelay } from './errors';

const debounce = 300;
const debounceMax = 2_000;
const interval = 60_000;

type Pool = { size: number; count: number; queue: Request[] };

type State = {
  db?: Database;
  timers: Map<Table['id'], { timeout: NodeJS.Timeout; deadline: number }>;
  tables: Set<Table['id']>;
  loop?: Promise<void>;
  pools: Map<string, Pool>;
  work: Set<Promise<void>>;
  controllers: Map<AbortController, string>;
  delays: Map<NodeJS.Timeout, Request>;
  timer?: NodeJS.Timeout;
};

const state: State = {
  timers: new Map(),
  tables: new Set(),
  pools: new Map(),
  work: new Set(),
  controllers: new Map(),
  delays: new Map()
};

/** Runs a request under its pool's slot, then retries it later, or sends its rows on and runs their tables again. */
const run = async (db: Database, request: Request): Promise<void> => {
  const controller = new AbortController();

  state.controllers.set(controller, request.group);

  try {
    await runRequest(db, request, controller.signal);

    if (!controller.signal.aborted)
      schedule(db, [
        request.table,
        ...routes.settle(
          db,
          request.table,
          request.cells.map(({ item }) => item)
        )
      ]);
  } catch (error) {
    const delay = retryDelay(error);

    if (delay !== undefined) {
      const timeout = setTimeout(() => {
        state.delays.delete(timeout);
        enqueue(db, { ...request, attempt: request.attempt + 1 });
      }, delay * 1000);

      state.delays.set(timeout, request);
    } else log.error('request failed', error, { field: request.field });
  } finally {
    state.controllers.delete(controller);
  }
};

const advance = (db: Database, pool: Pool) => {
  while (pool.count < pool.size && pool.queue.length) {
    const request = pool.queue.shift()!;

    const promise: Promise<void> = run(db, request).finally(() => {
      state.work.delete(promise);
      pool.count--;
      advance(db, pool);
    });

    pool.count++;
    state.work.add(promise);
  }
};

/** Queues a request in its pool, which runs as many at once as its key allows. */
const enqueue = (db: Database, request: Request) => {
  const pool = state.pools.get(request.pool) ?? {
    size: request.concurrent,
    count: 0,
    queue: []
  };

  state.pools.set(request.pool, pool);
  pool.queue.push(request);
  advance(db, pool);
};

/** Runs as many of a key's requests at once as its limits now allow. */
const resize = (key: Integration['id'], size: number) => {
  const pool = state.pools.get(key);

  if (!pool) return;

  pool.size = size;
  advance(state.db!, pool);
};

/** Dispatches the tables due, one at a time; a table scheduled while it dispatches is dispatched again after. */
const loop = (db: Database) => {
  state.loop ??= (async () => {
    for (const id of state.tables) {
      state.tables.delete(id);

      try {
        const { requests, names, items, rerun } = await dispatch(db, id);

        for (const request of requests) enqueue(db, request);

        if (items.length) schedule(db, [id, ...routes.settle(db, id, items)]);

        if (rerun) schedule(db, [id]);

        track(db, id, names);
      } catch (error) {
        log.error('dispatch failed', error, { table: id });
      }
    }
  })().finally(() => {
    state.loop = undefined;
  });
};

/** Runs the tables' queued cells once they have been quiet for a moment, or scheduled for long enough. */
const schedule = (db: Database, tables: Table['id'][]) => {
  state.db = db;

  for (const id of new Set(tables)) {
    const timer = state.timers.get(id);
    const deadline = timer?.deadline ?? Date.now() + debounceMax;

    clearTimeout(timer?.timeout);
    state.timers.set(id, {
      deadline,
      timeout: setTimeout(() => {
        state.timers.delete(id);
        state.tables.add(id);
        loop(db);
      }, Math.min(debounce, deadline - Date.now()))
    });
  }
};

/** Stops the groups' runs: drops what waits to run and aborts what runs, which then saves nothing. */
const cancel = (groups: string[]) => {
  for (const pool of state.pools.values())
    pool.queue = pool.queue.filter(({ group }) => !groups.includes(group));

  for (const [timeout, request] of state.delays)
    if (groups.includes(request.group)) {
      clearTimeout(timeout);
      state.delays.delete(timeout);
    }

  for (const [controller, group] of state.controllers)
    if (groups.includes(group)) controller.abort();
};

const poll = (db: Database) =>
  schedule(
    db,
    [...cells.groups(db), ...jobs.groups(db, 'fields')].map((group) =>
      group.replace(/^fields-/, '')
    )
  );

/** Settles what was running when the app last stopped, runs every table with cells to run, and looks again every minute. */
const start = (db: Database): void => {
  state.timer = setInterval(() => poll(db), interval);

  for (const { table, item } of cells.requeue(db))
    routes.settle(db, table, [item]);

  poll(db);
};

/** Settles everything due now, retries included, without waiting out their delays; for tests. */
const settle = async (): Promise<void> => {
  for (;;) {
    for (const [id, { timeout }] of state.timers) {
      clearTimeout(timeout);
      state.timers.delete(id);
      state.tables.add(id);
    }

    for (const [timeout, request] of state.delays) {
      clearTimeout(timeout);
      state.delays.delete(timeout);
      enqueue(state.db!, { ...request, attempt: request.attempt + 1 });
    }

    if (state.tables.size) loop(state.db!);

    if (!state.loop && !state.work.size) return;

    await Promise.allSettled([state.loop, ...state.work]);
  }
};

/** Stops the engine: nothing more is dispatched or retried, and what runs is aborted. */
const stop = () => {
  for (const { timeout } of state.timers.values()) clearTimeout(timeout);

  for (const timeout of state.delays.keys()) clearTimeout(timeout);

  for (const controller of state.controllers.keys()) controller.abort();

  clearInterval(state.timer);
  state.timers.clear();
  state.delays.clear();
  state.tables.clear();
  state.pools.clear();
  state.timer = undefined;
  state.db = undefined;
};

export const engine = { resize, schedule, cancel, start, settle, stop };
