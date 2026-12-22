import type { Capacity } from '@/core/rates/provider';
import { AccountApi, auth } from '@/core/vendors/account';

import { schema, type Enrichment, type Lead } from './types';

/** BetterContact's API (doc.bettercontact.rocks): finds emails and phones through a waterfall of providers in the background, charged only for what it finds. */
export class BetterContactApi extends AccountApi {
  readonly capacity: Capacity = {
    name: 'bettercontact',
    concurrent: 5,
    limits: []
  };
  protected base = 'https://app.bettercontact.rocks/api/v2';
  protected auth = auth.header('x-api-key');

  /** Reads the account's credits. */
  async test(): Promise<void> {
    await this.get('/account');
  }

  /** Starts enriching up to 100 leads, finding their emails and, when asked, their phones: its ID, to read it by. */
  async enrich(body: {
    data: Lead[];
    enrich_email_address?: boolean;
    enrich_phone_number?: boolean;
  }): Promise<string> {
    return schema.enrich.parse(await this.post('/async', body)).id;
  }

  /** Reads an enrichment: its status and, once it is terminated, each lead's email and phone. */
  async read(id: string): Promise<Enrichment> {
    return schema.enrichment.parse(
      await this.get(`/async/${encodeURIComponent(id)}`)
    );
  }
}
