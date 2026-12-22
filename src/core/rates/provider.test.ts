import { describe, it, expect, vi, beforeEach } from 'vitest';

const { throttle, charge, acquire, release } = vi.hoisted(() => ({
  throttle: vi.fn(),
  charge: vi.fn(),
  acquire: vi.fn(),
  release: vi.fn()
}));

vi.mock('@/core/rates/limit', async (original) => {
  const mod = await original<typeof import('./limit')>();
  return {
    ...mod,
    limiter: {
      ...mod.limiter,
      throttle,
      charge,
      acquire
    }
  };
});

vi.mock('@/shared/log', () => ({
  log: { info: vi.fn(), debug: vi.fn(), error: vi.fn() }
}));

import { Provider, type Capacity } from './provider';
import { Limit } from './limit';
import { TooManyRequests } from '@/core/errors';

class TestProvider extends Provider {
  readonly capacity: Capacity;
  constructor(limits: Limit[]) {
    super();
    this.capacity = { name: 'test', concurrent: 2, limits };
  }
}

const rpm = new Limit(1000, 60_000, 'rpm');
const tpm = new Limit(1000, 60_000, 'tpm', 'tokens');

describe('Provider', () => {
  let provider: TestProvider;

  beforeEach(() => {
    vi.clearAllMocks();
    throttle.mockResolvedValue(undefined);
    acquire.mockResolvedValue(release);
    provider = new TestProvider([rpm, tpm]);
  });

  it('holds a lease for each call, and gives it back however the call ends', async () => {
    await provider.run({}, async () => 'ok', {
      key: { id: 'acct', limits: { concurrent: 2 } }
    });
    await provider
      .run({}, async () => {
        throw new Error('Down');
      })
      .catch(() => {});

    expect(acquire).toHaveBeenCalledWith('test', 2, 'acct');
    expect(release).toHaveBeenCalledTimes(2);
  });

  it('calls nothing when no lease comes free in time', async () => {
    const fn = vi.fn();
    acquire.mockRejectedValueOnce(new TooManyRequests('concurrency', 1));

    await expect(provider.run({}, fn)).rejects.toBeInstanceOf(TooManyRequests);
    expect(fn).not.toHaveBeenCalled();
    expect(throttle).not.toHaveBeenCalled();
  });

  describe('run', () => {
    it('gates limits before calling fn', async () => {
      const order: string[] = [];
      throttle.mockImplementation(async () => {
        order.push('throttle');
      });

      await provider.run({}, async () => {
        order.push('fn');
        return 'ok';
      });

      expect(order).toEqual(['throttle', 'fn']);
    });

    it('reserves one request alongside the draw, on every limit at once', async () => {
      await provider.run({ tokens: 100 }, async () => 'ok', {
        key: { id: 'org:1', limits: { concurrent: 2 } }
      });

      expect(throttle).toHaveBeenCalledTimes(1);
      expect(throttle).toHaveBeenCalledWith(
        [rpm, tpm],
        { requests: 1, tokens: 100 },
        'org:1'
      );
    });

    it('never calls fn when the limits refuse', async () => {
      throttle.mockRejectedValue(new TooManyRequests('slow down', 30));
      const fn = vi.fn();

      await expect(provider.run({}, fn)).rejects.toBeInstanceOf(
        TooManyRequests
      );
      expect(fn).not.toHaveBeenCalled();
      expect(charge).not.toHaveBeenCalled();
    });

    it('charges the difference between the reservation and real usage', async () => {
      const meter = vi.fn().mockReturnValue({ inputTokens: 150 });

      await provider.run({ tokens: 100 }, async () => 'response', { meter });

      expect(meter).toHaveBeenCalledWith('response');
      expect(charge).toHaveBeenCalledWith(
        [rpm, tpm],
        { tokens: 50 },
        undefined
      );
    });

    it('refunds when the reservation overshot', async () => {
      await provider.run({ tokens: 100 }, async () => 'ok', {
        meter: () => ({ inputTokens: 40 })
      });

      expect(charge).toHaveBeenCalledWith(
        [rpm, tpm],
        { tokens: -60 },
        undefined
      );
    });

    it('refunds the token reservation when fn fails', async () => {
      const meter = vi.fn();

      await expect(
        provider.run(
          { tokens: 100 },
          vi.fn().mockRejectedValue(new Error('boom')),
          { meter }
        )
      ).rejects.toThrow('boom');

      // The request stays charged: it was made.
      expect(meter).not.toHaveBeenCalled();
      expect(charge).toHaveBeenCalledTimes(1);
      expect(charge).toHaveBeenCalledWith(
        [rpm, tpm],
        { tokens: -100 },
        undefined
      );
    });

    it('refunds the token reservation when fn throws synchronously', async () => {
      const error = new Error('invalid');
      const fn = () => {
        throw error;
      };

      await expect(
        provider.run({ tokens: 100 }, fn, { meter: vi.fn() })
      ).rejects.toBe(error);

      expect(charge).toHaveBeenCalledWith(
        [rpm, tpm],
        { tokens: -100 },
        undefined
      );
    });

    it('refunds the reservation and still resolves when meter throws', async () => {
      const meter = () => {
        throw new Error('no usage');
      };

      await expect(
        provider.run({ tokens: 100 }, async () => 'ok', { meter })
      ).resolves.toBe('ok');

      expect(charge).toHaveBeenCalledWith(
        [rpm, tpm],
        { tokens: -100 },
        undefined
      );
    });
  });
});
