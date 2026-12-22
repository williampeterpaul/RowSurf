import { Limit } from '@/core/rates/limit';
import type { Capacity } from '@/core/rates/provider';
import { AccountApi, auth } from '@/core/vendors/account';
import {
  schema,
  type Campaign,
  type Lead,
  type Options,
  type Summary
} from './types';

export class SmartleadApi extends AccountApi {
  static readonly capacity: Capacity = {
    name: 'smartlead',
    concurrent: 2,
    limits: [new Limit(10, 1_000, 'smartlead:rps')]
  };
  readonly capacity = SmartleadApi.capacity;
  protected base = 'https://server.smartlead.ai/api/v1';
  protected auth = auth.query('api_key');

  async test(): Promise<void> {
    await this.get('/campaigns/');
  }

  async campaigns(): Promise<Campaign[]> {
    return schema.campaigns.parse(await this.get('/campaigns/'));
  }

  async add(
    campaign: string,
    lead: Lead,
    { otherCampaigns }: Options = {}
  ): Promise<Summary> {
    const response = await this.post(
      `/campaigns/${encodeURIComponent(campaign)}/leads`,
      {
        lead_list: [lead],
        settings: {
          ignore_global_block_list: false,
          ignore_unsubscribe_list: false,
          ignore_community_bounce_list: false,
          ignore_duplicate_leads_in_other_campaign: !!otherCampaigns
        }
      }
    );

    return schema.summary.parse(response ?? {});
  }
}
