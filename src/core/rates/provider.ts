import { TRPCError } from '@trpc/server';

import type Integration from '@/shared/entities/integration';
import type { Limits } from '@/shared/entities/integration';
import { retryDelay } from '@/core/engine/errors';
import { log } from '@/shared/log';
import { Limit, limiter, type Usage } from '@/core/rates/limit';

export type Tokens = { inputTokens?: number; outputTokens?: number };

export type Capacity = {
  name: string;
  concurrent: number;
  limits: Limit[];
  scope?: 'field';
};

/** The key a call is made with: what its limits are counted against, and how hard it may be used. */
type Key = Pick<Integration, 'id' | 'limits'>;

export abstract class Provider {
  abstract readonly capacity: Capacity;

  /**
   * Makes a call within the capacity, on the key when it has one: waits for a lease, for the key's
   * pause and for its limits, then charges what the call used. A 429 pauses every call on the key
   * for as long as the API asks.
   */
  public async run<T>(
    usage: Usage,
    fn: () => PromiseLike<T>,
    {
      key,
      meter = () => ({})
    }: { key?: Key; meter?: (result: T) => Tokens } = {}
  ): Promise<T> {
    const { name } = this.capacity;
    const { concurrent, rpm, tpm }: Limits = key?.limits ?? {
      concurrent: this.capacity.concurrent
    };
    const limits = [
      ...this.capacity.limits,
      ...(rpm ? [new Limit(rpm, 60_000, `${name}:rpm`)] : []),
      ...(tpm ? [new Limit(tpm, 60_000, `${name}:tpm`, 'tokens')] : [])
    ];
    const scope = key?.id;
    const release = await limiter.acquire(name, concurrent, scope);

    try {
      await limiter.wait(name, scope);

      try {
        await limiter.throttle(limits, { requests: 1, ...usage }, scope);
      } catch (error) {
        log.error(`${name}: limited`, error);
        throw error;
      }

      let tokens: Tokens | undefined;

      try {
        const result = await fn();

        try {
          tokens = meter(result);
        } catch (error) {
          log.error(`${name}: unmetered`, error);
        }

        return result;
      } catch (error) {
        const { statusCode, status } = error as {
          statusCode?: number;
          status?: number;
        };
        const delay = retryDelay(error);

        if (
          delay !== undefined &&
          (statusCode === 429 ||
            status === 429 ||
            (error instanceof TRPCError && error.code === 'TOO_MANY_REQUESTS'))
        ) {
          log.error(`${name}: 429, paused for ${delay}s`);
          limiter.pause(name, delay, scope);
        }

        throw error;
      } finally {
        const { inputTokens = 0, outputTokens = 0 } = tokens ?? {};

        limiter.charge(
          limits,
          { tokens: inputTokens + outputTokens - (usage.tokens ?? 0) },
          scope
        );
      }
    } finally {
      release();
    }
  }
}
