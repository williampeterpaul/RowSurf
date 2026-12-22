import { Limit } from '@/core/rates/limit';
import type { Capacity } from '@/core/rates/provider';
import { AccountApi, auth } from '@/core/vendors/account';
import { schema, type Campaign, type Lead, type Summary } from './types';

const pagesMax = 5;

export class HeyReachApi extends AccountApi {
  static readonly capacity: Capacity = {
    name: 'heyreach',
    concurrent: 5,
    limits: [new Limit(4, 1_000, 'heyreach:rps')]
  };
  readonly capacity = HeyReachApi.capacity;
  protected base = 'https://api.heyreach.io/api/public';
  protected auth = auth.header('x-api-key');

  async test(): Promise<void> {
    await this.get('/auth/CheckApiKey');
  }

  async campaigns(): Promise<Campaign[]> {
    const campaigns: Campaign[] = [];

    for (let page = 0; page < pagesMax; page++) {
      const { items, totalCount } = schema.campaigns.parse(
        await this.post('/campaign/GetAll', {
          offset: campaigns.length,
          limit: 100
        })
      );

      campaigns.push(...items);

      if (!items.length || campaigns.length >= totalCount) break;
    }

    return campaigns;
  }

  async add(campaign: string, lead: Lead): Promise<Summary> {
    const response = await this.post('/campaign/AddLeadsToCampaignV2', {
      campaignId: Number(campaign),
      accountLeadPairs: [{ lead }],
      resumeFinishedCampaign: true,
      resumePausedCampaign: false
    });

    return schema.summary.parse(response ?? {});
  }
}
