import { Limit } from '@/core/rates/limit';
import type { Capacity } from '@/core/rates/provider';
import { AccountApi, auth } from '@/core/vendors/account';

import { schema, type Company, type Enrichment, type Person } from './types';

/** Prospeo's API (prospeo.io/api-docs): finds people's work emails and mobile numbers, and companies' details, charged only when it finds something. */
export class ProspeoApi extends AccountApi {
  static readonly capacity: Capacity = {
    name: 'prospeo',
    concurrent: 5,
    limits: [new Limit(5, 1_000, 'prospeo:rps')]
  };
  readonly capacity = ProspeoApi.capacity;
  protected base = 'https://api.prospeo.io';
  protected auth = auth.header('x-key');

  /** Reads the account's details, which costs nothing. */
  async test(): Promise<void> {
    await this.get('/account-information');
  }

  readonly enrich = {
    /** Finds someone's email, and their mobile when asked, by their name and company, LinkedIn profile or email; Prospeo fails with NO_MATCH when it finds no one. */
    person: async (body: {
      data: Person;
      only_verified_email?: boolean;
      enrich_mobile?: boolean;
      only_verified_mobile?: boolean;
    }): Promise<Enrichment> =>
      schema.enrichment.parse(await this.post('/enrich-person', body)),
    /** Finds a company's details by its website, LinkedIn page or name; Prospeo fails with NO_MATCH when it finds none. */
    company: async (body: {
      data: {
        company_website?: string;
        company_linkedin_url?: string;
        company_name?: string;
      };
    }): Promise<Company> =>
      schema.company.parse(await this.post('/enrich-company', body))
  };
}
