import { BadRequest } from '@/core/errors';
import type { Capacity } from '@/core/rates/provider';
import { AccountApi, auth } from '@/core/vendors/account';

import { schema, type Company, type Posts, type Profile } from './types';

/** The body when HarvestAPI read what was asked, or else the error it names beside it. */
const ensureSuccess = (body: { error?: string } | null) => {
  if (!body?.error) return body;

  throw new BadRequest(body.error);
};

/** HarvestAPI (docs.harvestapi.io): LinkedIn data, billed in credits by the call. */
export class HarvestApi extends AccountApi {
  static readonly capacity: Capacity = {
    name: 'harvest',
    concurrent: 10,
    limits: []
  };
  readonly capacity = HarvestApi.capacity;
  protected base = 'https://api.harvestapi.io';
  protected auth = auth.header('x-api-key');

  /** Reads the key's user. */
  async test(): Promise<void> {
    await this.get('/users/my-api-user');
  }

  readonly linkedin = {
    /** Reads a LinkedIn profile by its URL, public identifier or ID: only its main sections when `main` is set, for fewer credits, and with a verified email when `findEmail` is, for more. */
    profile: async (params: {
      query: string;
      main?: 'true';
      findEmail?: 'true';
    }): Promise<Profile> =>
      schema.profile.parse(
        ensureSuccess(await this.get('/linkedin/profile', params))
      ),
    /** Reads a LinkedIn company by its URL, universal name or ID. */
    company: async (query: string): Promise<Company> =>
      schema.company.parse(
        ensureSuccess(await this.get('/linkedin/company', { query }))
      ),
    /** Reads a person's recent posts by their profile's URL, public identifier or ID. */
    profilePosts: async (profile: string): Promise<Posts> =>
      schema.posts.parse(
        ensureSuccess(await this.get('/linkedin/profile-posts', { profile }))
      ),
    /** Reads a company's recent posts by its page's URL, universal name or ID. */
    companyPosts: async (company: string): Promise<Posts> =>
      schema.posts.parse(
        ensureSuccess(await this.get('/linkedin/company-posts', { company }))
      )
  };
}
