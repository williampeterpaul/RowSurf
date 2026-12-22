import { Limit } from '@/core/rates/limit';
import type { Capacity } from '@/core/rates/provider';
import { AccountApi, type Auth } from '@/core/vendors/account';
import { schema, type Campaign, type Lead, type Options } from './types';

const pagesMax = 5;
const limit = 100;

export class LemlistApi extends AccountApi {
  static readonly capacity: Capacity = {
    name: 'lemlist',
    concurrent: 5,
    limits: [new Limit(20, 2_000, 'lemlist:burst')]
  };
  readonly capacity = LemlistApi.capacity;
  protected base = 'https://api.lemlist.com/api';
  protected auth: Auth = (token) => ({
    headers: {
      authorization: `Basic ${Buffer.from(`:${token}`).toString('base64')}`
    }
  });

  async test(): Promise<void> {
    await this.get('/team');
  }

  async campaigns(): Promise<Campaign[]> {
    const campaigns: Campaign[] = [];

    for (let page = 0; page < pagesMax; page++) {
      const items = schema.campaigns.parse(
        await this.get('/campaigns', {
          version: 'v2',
          limit,
          offset: campaigns.length
        })
      );

      campaigns.push(...items);

      if (items.length < limit) break;
    }

    return campaigns;
  }

  async add(
    campaign: string,
    lead: Lead,
    { deduplicate }: Options = {}
  ): Promise<void> {
    await this.request({
      url: `${this.base}/campaigns/${encodeURIComponent(campaign)}/leads/`,
      method: 'POST',
      params: { deduplicate: !!deduplicate },
      body: lead
    });
  }
}
