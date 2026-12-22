import { TRPCError } from '@trpc/server';
import { APIConnectionError, APIError } from '@typesafe-ai/sdk';
import { APICallError } from 'ai';

import { parseRetryAfter, retryFallback } from '@/core/request';

/** Seconds to wait out a failure worth trying again; undefined when it is final. */
export const retryDelay = (error: unknown): number | undefined =>
  error instanceof TRPCError &&
  'retryAfter' in error &&
  typeof error.retryAfter === 'number'
    ? error.retryAfter
    : APICallError.isInstance(error) && error.isRetryable
    ? parseRetryAfter(new Headers(error.responseHeaders)) ?? retryFallback
    : error instanceof APIError && (error.status === 429 || error.status >= 500)
    ? parseRetryAfter(error.headers) ?? retryFallback
    : error instanceof APIConnectionError
    ? retryFallback
    : undefined;
