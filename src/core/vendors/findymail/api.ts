import type { Capacity } from '@/core/rates/provider';
import { AccountApi, auth } from '@/core/vendors/account';

import { schema, type Search } from './types';

/** Findymail's API (app.findymail.com/docs): searches for verified work emails, a credit each only when they find one. */
export class FindymailApi extends AccountApi {
  static readonly capacity: Capacity = {
    name: 'findymail',
    concurrent: 25,
    limits: []
  };
  readonly capacity = FindymailApi.capacity;
  protected base = 'https://app.findymail.com/api';
  protected auth = auth.bearer;

  /** Reads the account's credits. */
  async test(): Promise<void> {
    await this.get('/credits');
  }

  readonly search = {
    /** Finds someone's email by their full name and their company's domain, or else its name. */
    name: async (body: { name: string; domain: string }): Promise<Search> =>
      schema.search.parse(await this.post('/search/name', body)),
    /** Finds someone's email by their LinkedIn profile's URL or username. */
    profile: async (body: { linkedin_url: string }): Promise<Search> =>
      schema.search.parse(await this.post('/search/business-profile', body))
  };
}
