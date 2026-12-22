import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

import { Limit, waitMax } from './limit';

const now = 1_700_000_000_000;

const rpm = new Limit(1000, 60_000, 'test:rpm');
const tpm = new Limit(1000, 60_000, 'tpm', 'tokens');

// Each test loads the module afresh, so it starts with no buckets or leases, and the error it throws with it.
let { limiter } = await import('./limit');
let { TooManyRequests } = await import('@/core/errors');

beforeEach(async () => {
  vi.resetModules();
  ({ limiter } = await import('./limit'));
  ({ TooManyRequests } = await import('@/core/errors'));
  vi.useFakeTimers();
  vi.setSystemTime(now);
});

afterEach(() => vi.useRealTimers());

describe('charge', () => {
  it('leaves out limits whose field is absent or zero', () => {
    expect(limiter.charge([rpm, tpm], { requests: 1, tokens: 0 })).toEqual({
      ok: true,
      readyAt: now,
      names: ['test:rpm']
    });
  });

  it('draws on every limit at once, ready once the deepest deficit is repaid', () => {
    expect(limiter.charge([rpm, tpm], { requests: 1, tokens: 1300 })).toEqual({
      ok: true,
      readyAt: now + 18_000,
      names: ['test:rpm', 'tpm']
    });
  });

  it('lands a draw however far off it is ready, with no horizon', () => {
    expect(limiter.charge([tpm], { tokens: 3000 })).toEqual({
      ok: true,
      readyAt: now + 120_000,
      names: ['tpm']
    });
    expect(limiter.charge([tpm], { tokens: 1 }).readyAt).toBe(now + 120_060);
  });

  it('takes a negative draw as a refund', () => {
    limiter.charge([tpm], { tokens: 1000 });
    limiter.charge([tpm], { tokens: -450 });

    expect(limiter.charge([tpm], { tokens: 450 }).readyAt).toBe(now);
    expect(limiter.charge([tpm], { tokens: 1 }).readyAt).toBe(now + 60);
  });

  it('keeps a bucket for each scope, one for every caller by default', () => {
    limiter.charge([rpm], { requests: 1000 }, 'org:1');

    expect(limiter.charge([rpm], { requests: 1000 }, 'org:2').readyAt).toBe(
      now
    );
    expect(limiter.charge([rpm], { requests: 1000 }).readyAt).toBe(now);
    expect(limiter.charge([rpm], { requests: 1 }, 'org:1').readyAt).toBe(
      now + 60
    );
  });

  it("refills continuously, up to one interval's worth", () => {
    limiter.charge([rpm], { requests: 1000 });
    vi.advanceTimersByTime(30_000);

    expect(limiter.charge([rpm], { requests: 500 }).readyAt).toBe(now + 30_000);
    expect(limiter.charge([rpm], { requests: 1 }).readyAt).toBe(now + 30_060);

    vi.advanceTimersByTime(600_000);

    expect(limiter.charge([rpm], { requests: 1000 }).readyAt).toBe(
      now + 630_000
    );
    expect(limiter.charge([rpm], { requests: 1 }).readyAt).toBe(now + 630_060);
  });
});

describe('throttle', () => {
  it('returns at once when the slot is due now', async () => {
    const done = vi.fn();

    limiter.throttle([rpm, tpm], {}).then(done);
    limiter.throttle([tpm], { tokens: 300 }).then(done);
    await vi.advanceTimersByTimeAsync(0);

    expect(done).toHaveBeenCalledTimes(2);
  });

  it('waits in-process for a slot within waitMax', async () => {
    const done = vi.fn();

    limiter.charge([tpm], { tokens: 1000 });
    limiter.throttle([tpm], { tokens: 500 }).then(done);
    await vi.advanceTimersByTimeAsync(29_999);

    expect(done).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);

    expect(done).toHaveBeenCalledOnce();
  });

  it('throws without drawing on any limit when one cannot admit the draw within waitMax', async () => {
    const error = await limiter
      .throttle([rpm, tpm], {
        requests: 1,
        tokens: 2500
      })
      .catch((e) => e);

    expect(error).toBeInstanceOf(TooManyRequests);
    expect(error.message).toMatch(/test:rpm, tpm/);
    expect(error.retryAfter).toBe(90);
    expect(
      limiter.charge([rpm, tpm], { requests: 1000, tokens: 1000 }).readyAt
    ).toBe(now);
  });
});

describe('acquire', () => {
  it('holds up to its limit of leases at once, for each name and scope, until one is given back', async () => {
    const onGrant = vi.fn();

    await limiter.acquire('vendor', 2);
    const release = await limiter.acquire('vendor', 2);
    limiter.acquire('vendor', 2).then(onGrant);
    await limiter.acquire('vendor', 2, 'acct');
    await limiter.acquire('other', 2);
    await vi.advanceTimersByTimeAsync(10_000);

    expect(onGrant).not.toHaveBeenCalled();

    release();
    await vi.advanceTimersByTimeAsync(1_000);

    expect(onGrant).toHaveBeenCalledOnce();
  });

  it('hands a lease that comes free to whoever has waited longest', async () => {
    const first = vi.fn();
    const second = vi.fn();

    const release = await limiter.acquire('vendor', 1);
    limiter.acquire('vendor', 1).then(first);
    await vi.advanceTimersByTimeAsync(500);
    limiter.acquire('vendor', 1).then(second);
    await vi.advanceTimersByTimeAsync(500);
    release();
    await vi.advanceTimersByTimeAsync(1_000);

    expect(first).toHaveBeenCalledOnce();
    expect(second).not.toHaveBeenCalled();

    first.mock.calls[0][0]();
    await vi.advanceTimersByTimeAsync(1_000);

    expect(second).toHaveBeenCalledOnce();
  });

  it('gives up after waiting waitMax, to come back shortly', async () => {
    const onReject = vi.fn();

    await limiter.acquire('vendor', 1);
    limiter.acquire('vendor', 1).catch(onReject);
    await vi.advanceTimersByTimeAsync(waitMax / 2);

    expect(onReject).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(waitMax / 2);

    expect(onReject).toHaveBeenCalledWith(expect.any(TooManyRequests));
    expect(onReject.mock.calls[0][0].retryAfter).toBe(1);
  });
});
