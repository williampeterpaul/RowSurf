import { StatusCodes } from 'http-status-codes';

import type { Capacity } from '@/core/rates/provider';
import { HttpError, retryFallback } from '@/core/request';
import { AccountApi, auth } from '@/core/vendors/account';

import { schema, type Check } from './types';

// NeverBounce reports most failures in a 200, naming them in its status: each maps to its HTTP code, any other to a bad gateway.
const failures: Record<string, number> = {
  auth_failure: StatusCodes.UNAUTHORIZED,
  bad_referrer: StatusCodes.FORBIDDEN,
  throttle_triggered: StatusCodes.TOO_MANY_REQUESTS,
  temp_unavail: StatusCodes.SERVICE_UNAVAILABLE
};

/** The body when NeverBounce did what was asked, or else the failure its status names, retried where its docs say to try again. */
const ensureSuccess = (body: { status?: string; message?: string } | null) => {
  if (body?.status === 'success') return body;

  const code = failures[body?.status ?? ''] ?? StatusCodes.BAD_GATEWAY;

  throw new HttpError(
    code,
    body?.message || body?.status,
    code === StatusCodes.TOO_MANY_REQUESTS ||
    code === StatusCodes.SERVICE_UNAVAILABLE
      ? retryFallback
      : undefined
  );
};

/** NeverBounce's API (developers.neverbounce.com): checks whether an email address is real. */
export class NeverBounceApi extends AccountApi {
  static readonly capacity: Capacity = {
    name: 'neverbounce',
    concurrent: 10,
    limits: []
  };
  readonly capacity = NeverBounceApi.capacity;
  protected base = 'https://api.neverbounce.com/v4.2';
  protected auth = auth.query('key');

  /** Reads the account's credits. */
  async test(): Promise<void> {
    ensureSuccess(await this.get('/account/info'));
  }

  /** Checks one email address. */
  async check(email: string): Promise<Check> {
    return schema.check.parse(
      ensureSuccess(await this.get('/single/check', { email }))
    );
  }
}
