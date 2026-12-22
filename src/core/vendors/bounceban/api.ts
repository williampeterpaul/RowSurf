import { Limit } from '@/core/rates/limit';
import type { Capacity } from '@/core/rates/provider';
import { AccountApi, auth } from '@/core/vendors/account';

import { schema, type Verification } from './types';

/** BounceBan's API (bounceban.com/public/doc): verifies email addresses, catch-alls included, a credit each. */
export class BounceBanApi extends AccountApi {
  static readonly capacity: Capacity = {
    name: 'bounceban',
    concurrent: 10,
    limits: [new Limit(25, 1_000, 'bounceban:rps')]
  };
  readonly capacity = BounceBanApi.capacity;
  protected base = 'https://api.bounceban.com/v1';
  protected auth = auth.header('authorization');
  // BounceBan takes up to 80 seconds to verify an email, so the timeout is longer than that.
  protected timeout = 90_000;

  /** Reads the account's credits. */
  async test(): Promise<void> {
    await this.get('/account');
  }

  /** Verifies one email, on the host that responds once it is done. After 80 seconds it fails with a 408 and is retried, which costs nothing for 30 minutes. */
  async verify(email: string): Promise<Verification> {
    return schema.verification.parse(
      await this.request({
        url: 'https://api-waterfall.bounceban.com/v1/verify/single',
        method: 'GET',
        params: { email }
      })
    );
  }
}
