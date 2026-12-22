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

const pagesMax = 5;

export class InstantlyApi extends AccountApi {
  static readonly capacity: Capacity = {
    name: 'instantly',
    concurrent: 10,
    limits: [new Limit(100, 1_000, 'instantly:rps')]
  };
  readonly capacity = InstantlyApi.capacity;
  protected base = 'https://api.instantly.ai/api/v2';
  protected auth = auth.bearer;

  async test(): Promise<void> {
    await this.get('/campaigns', { limit: 1 });
  }

  async add(
    campaign: string,
    lead: Lead,
    { skipWorkspace, skipCampaign }: Options = {}
  ): Promise<Summary> {
    const response = await this.post('/leads/add', {
      campaign_id: campaign,
      leads: [lead],
      skip_if_in_workspace: !!skipWorkspace,
      skip_if_in_campaign: !!skipCampaign
    });

    return schema.summary.parse(response ?? {});
  }

  async campaigns(): Promise<Campaign[]> {
    const campaigns: Campaign[] = [];
    let cursor: string | undefined;

    for (let page = 0; page < pagesMax; page++) {
      const { items, next_starting_after } = schema.campaigns.parse(
        await this.get('/campaigns', { limit: 100, starting_after: cursor })
      );

      campaigns.push(...items);

      cursor = next_starting_after ?? undefined;
      if (!cursor) break;
    }

    return campaigns;
  }
}
