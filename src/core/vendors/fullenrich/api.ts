import type { Capacity } from '@/core/rates/provider';
import { AccountApi, auth } from '@/core/vendors/account';

import { schema, type Contact, type Enrichment } from './types';

/** FullEnrich's API (docs.fullenrich.com): finds emails and phones through a waterfall of providers in the background, charged only for what it finds. */
export class FullEnrichApi extends AccountApi {
  readonly capacity: Capacity = {
    name: 'fullenrich',
    concurrent: 5,
    limits: []
  };
  protected base = 'https://app.fullenrich.com/api/v2';
  protected auth = auth.bearer;

  /** Verifies the key. */
  async test(): Promise<void> {
    await this.get('/account/keys/verify');
  }

  readonly contact = {
    /** Starts enriching up to 100 contacts, each with the fields it asks for: its ID, to read it by. */
    enrich: async (body: {
      name: string;
      data: Contact[];
    }): Promise<string> =>
      schema.enrich.parse(await this.post('/contact/enrich/bulk', body))
        .enrichment_id
  };

  /** Reads an enrichment once it is done; until then FullEnrich refuses with a 400 coded error.enrichment.in_progress. */
  async read(id: string): Promise<Enrichment> {
    return schema.enrichment.parse(
      await this.get(`/contact/enrich/bulk/${encodeURIComponent(id)}`)
    );
  }
}
