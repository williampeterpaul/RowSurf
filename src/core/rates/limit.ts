import { TooManyRequests } from '@/core/errors';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export type Usage = {
  requests?: number;
  tokens?: number;
};

export const waitMax = 60_000;

type Bucket = { tokens: number; updatedAt: number };
type Waiter = { limit: number; grant: () => void };
type Pool = { count: number; queue: Waiter[] };

const state = {
  buckets: new Map<string, Bucket>(),
  leases: new Map<string, Pool>(),
  pauses: new Map<string, number>()
};

/**
 * Holds one of `limit` leases on `name` until it is given back. Callers wait for one in the order
 * they came, each for up to `waitMax`.
 */
const acquire = (
  name: string,
  limit: number,
  scope = 'all'
): Promise<() => void> =>
  new Promise((resolve, reject) => {
    const key = `${name}:${scope}`;
    const pool: Pool = state.leases.get(key) ?? { count: 0, queue: [] };

    state.leases.set(key, pool);

    const grant = () => {
      pool.count++;
      resolve(() => {
        pool.count--;

        while (pool.queue.length && pool.count < pool.queue[0].limit)
          pool.queue.shift()?.grant();
      });
    };

    if (pool.count < limit && !pool.queue.length) return grant();

    const waiter: Waiter = {
      limit,
      grant: () => {
        clearTimeout(timeout);
        grant();
      }
    };
    const timeout = setTimeout(() => {
      pool.queue.splice(pool.queue.indexOf(waiter), 1);
      reject(new TooManyRequests(`concurrency limit: ${name} exceeded`, 1));
    }, waitMax);

    pool.queue.push(waiter);
  });

/** A rate limit on one field of a `Usage`, enforced as a token bucket. */
export class Limit {
  constructor(
    readonly rate: number,
    readonly interval: number,
    readonly name: string,
    readonly meter: keyof Usage = 'requests'
  ) {}
}

type Charge = { ok: boolean; readyAt: number; names: string[] };

/**
 * Charges every limit `usage` meters at once, so it is admitted by all of them or none; negative
 * fields refund. Each bucket refills continuously up to one interval's worth and may go negative;
 * the slot comes due once the deepest deficit is repaid. A request beyond `waitLimit` is refused
 * unwritten.
 */
const charge = (
  limits: Limit[],
  usage: Usage,
  scope = 'all',
  waitLimit = Infinity
): Charge => {
  const targets = limits.filter((limit) => usage[limit.meter]);
  const now = Date.now();
  const entries = targets.map((limit) => {
    const key = `${limit.name}:${scope}`;
    const bucket = state.buckets.get(key) ?? {
      tokens: limit.rate,
      updatedAt: now
    };
    const tokens = Math.min(
      limit.rate,
      bucket.tokens +
        (Math.max(0, now - bucket.updatedAt) * limit.rate) / limit.interval
    );
    const balance = Math.min(limit.rate, tokens - (usage[limit.meter] ?? 0));

    return {
      key,
      bucket: { tokens: balance, updatedAt: Math.max(bucket.updatedAt, now) },
      wait: (-balance * limit.interval) / limit.rate
    };
  });
  const duration = Math.max(0, ...entries.map(({ wait }) => wait));
  const readyAt = Math.ceil(now + duration);
  const names = targets.map(({ name }) => name);

  if (duration > waitLimit) return { ok: false, readyAt, names };

  for (const { key, bucket } of entries) state.buckets.set(key, bucket);

  return { ok: true, readyAt, names };
};

/**
 * Charges ahead for what the caller expects to use. A slot within `waitMax` is
 * waited for in-process; a later one throws with the time until it is ready.
 */
const throttle = async (
  limits: Limit[],
  usage: Usage,
  scope = 'all'
): Promise<void> => {
  const result = charge(limits, usage, scope, waitMax);
  const duration = Math.max(0, result.readyAt - Date.now());

  if (!result.ok)
    throw new TooManyRequests(
      `rate limit: ${result.names.join(', ')} exceeded`,
      Math.ceil(duration / 1000)
    );

  if (duration) await sleep(duration);
};

/** Holds every call on `name` for `seconds` from now, as when its API returned 429. */
const pause = (name: string, seconds: number, scope = 'all') => {
  const key = `${name}:${scope}`;

  state.pauses.set(
    key,
    Math.max(state.pauses.get(key) ?? 0, Date.now() + seconds * 1000)
  );
};

/** Waits out a pause on `name` that ends within `waitMax`; a later one throws with the time until it ends. */
const wait = async (name: string, scope = 'all'): Promise<void> => {
  const duration = (state.pauses.get(`${name}:${scope}`) ?? 0) - Date.now();

  if (duration <= 0) return;

  if (duration > waitMax)
    throw new TooManyRequests(`${name} paused`, Math.ceil(duration / 1000));

  await sleep(duration);
};

export const limiter = { acquire, charge, throttle, pause, wait };
