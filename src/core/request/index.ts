import { TRPCError, type TRPC_ERROR_CODE_KEY } from '@trpc/server';
import { StatusCodes, getReasonPhrase } from 'http-status-codes';

import { log } from '@/shared/log';

const codes: Record<number, TRPC_ERROR_CODE_KEY> = {
  [StatusCodes.BAD_REQUEST]: 'BAD_REQUEST',
  [StatusCodes.UNAUTHORIZED]: 'UNAUTHORIZED',
  [StatusCodes.FORBIDDEN]: 'FORBIDDEN',
  [StatusCodes.NOT_FOUND]: 'NOT_FOUND',
  [StatusCodes.REQUEST_TIMEOUT]: 'TIMEOUT',
  [StatusCodes.CONFLICT]: 'CONFLICT',
  [StatusCodes.UNPROCESSABLE_ENTITY]: 'UNPROCESSABLE_CONTENT',
  [StatusCodes.TOO_MANY_REQUESTS]: 'TOO_MANY_REQUESTS',
  [StatusCodes.BAD_GATEWAY]: 'BAD_GATEWAY',
  [StatusCodes.SERVICE_UNAVAILABLE]: 'SERVICE_UNAVAILABLE',
  [StatusCodes.GATEWAY_TIMEOUT]: 'GATEWAY_TIMEOUT'
};

/** A failed response: its status, what the API said, and when to try again. */
export class HttpError extends TRPCError {
  readonly statusCode: number;
  readonly retryAfter?: number;

  constructor(statusCode: number, message?: string, retryAfter?: number) {
    super({
      code: codes[statusCode] ?? 'BAD_GATEWAY',
      message: message ?? getReasonPhrase(statusCode)
    });
    this.statusCode = statusCode;
    this.retryAfter = retryAfter;
  }
}

const retryHeaders = [
  'retry-after',
  'ratelimit-reset',
  'x-ratelimit-reset',
  'x-rate-limit-reset'
] as const;

const retryBuffer = 2;
export const retryFallback = 5;

const toSeconds = (value: string): number | undefined => {
  const seconds = Number(value);
  if (isNaN(seconds)) {
    const date = Date.parse(value);
    return isNaN(date)
      ? undefined
      : Math.max(0, Math.ceil((date - Date.now()) / 1000));
  }
  return seconds > 1e9
    ? Math.max(0, seconds - Math.floor(Date.now() / 1000))
    : seconds;
};

export const parseRetryAfter = (headers: Headers): number | undefined => {
  for (const name of retryHeaders) {
    const value = headers.get(name);
    if (value) {
      const seconds = toSeconds(value);
      if (seconds !== undefined) return seconds + retryBuffer;
    }
  }
};

export type Params = Record<
  string,
  string | number | boolean | null | undefined
>;

/** The most descriptive message a failed response gives, wherever its API puts it. */
export const describe = (data: any, status: number): string =>
  [
    data?.message,
    data?.msg,
    data?.error?.message,
    data?.error?.error,
    data?.error_description,
    data?.errors?.[0]?.message,
    data?.error,
    data?.error_code,
    data?.errorMessage,
    data?.detail?.message,
    data?.detail?.error,
    data?.detail,
    data
  ].find(
    (message): message is string =>
      typeof message === 'string' && !!message.trim()
  ) ?? `Request failed with ${status}`;

export const request = async ({
  url,
  token,
  params,
  json,
  method = 'GET',
  timeout,
  idempotent = ['GET', 'HEAD', 'PUT', 'DELETE'].includes(method),
  signal = timeout ? AbortSignal.timeout(timeout) : undefined,
  ...init
}: {
  url: string;
  token?: string;
  params?: Params;
  json?: unknown;
  timeout?: number;
  idempotent?: boolean;
} & Omit<RequestInit, 'body'>) => {
  const target = new URL(url);

  for (const [key, value] of Object.entries(params ?? {}))
    if (value != null && value !== '')
      target.searchParams.set(key, String(value));

  const body = json !== undefined;
  const headers = new Headers(init.headers);

  if (body) headers.set('content-type', 'application/json');

  if (token) headers.set('authorization', `Bearer ${token}`);

  const res = await fetch(target, {
    ...init,
    method,
    headers,
    signal,
    ...(body && { body: JSON.stringify(json) })
  }).catch((error: Error) => {
    if (!idempotent || error.name === 'AbortError') throw error;

    throw new HttpError(
      error.name === 'TimeoutError'
        ? StatusCodes.GATEWAY_TIMEOUT
        : StatusCodes.BAD_GATEWAY,
      undefined,
      retryFallback
    );
  });

  const text = await res.text();
  const data = text
    ? /[/+]json/.test(res.headers.get('Content-Type') ?? '')
      ? JSON.parse(text)
      : text
    : null;

  if (res.ok) return data;

  const retryAfter =
    res.status === 429 ||
    (idempotent && (res.status === 408 || res.status >= 500))
      ? parseRetryAfter(res.headers) ?? retryFallback
      : undefined;
  log.debug('request failed', {
    status: res.status,
    data,
    retryAfter
  });
  throw new HttpError(res.status, describe(data, res.status), retryAfter);
};
