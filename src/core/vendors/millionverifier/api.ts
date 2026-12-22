import { BadRequest } from '@/core/errors';
import type { Capacity } from '@/core/rates/provider';
import { AccountApi, auth } from '@/core/vendors/account';

import { schema, type Check } from './types';

/** The body when MillionVerifier did what was asked, or else the error it names, which it reports in a 200. */
const ensureSuccess = (body: { error?: string } | null) => {
  if (!body?.error) return body;

  throw new BadRequest(body.error);
};

/** MillionVerifier's API (developer.millionverifier.com): checks whether an email address is real. */
export class MillionVerifierApi extends AccountApi {
  static readonly capacity: Capacity = {
    name: 'millionverifier',
    concurrent: 10,
    limits: []
  };
  readonly capacity = MillionVerifierApi.capacity;
  protected base = 'https://api.millionverifier.com/api/v3';
  protected auth = auth.query('api');

  /** Reads the account's credits. */
  async test(): Promise<void> {
    ensureSuccess(await this.get('/credits'));
  }

  /** Checks one email address. */
  async check(email: string): Promise<Check> {
    return schema.check.parse(ensureSuccess(await this.get('/', { email })));
  }
}
