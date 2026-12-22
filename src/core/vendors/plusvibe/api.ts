import { Limit } from '@/core/rates/limit';
import type { Capacity } from '@/core/rates/provider';
import { AccountApi, auth } from '@/core/vendors/account';
import {
  schema,
  type Campaign,
  type Group,
  type Lead,
  type Options,
  type Summary,
  type Workspace
} from './types';

const pagesMax = 5;

export class PlusVibeApi extends AccountApi {
  static readonly capacity: Capacity = {
    name: 'plusvibe',
    concurrent: 5,
    limits: [new Limit(10, 1_000, 'plusvibe:rps')]
  };
  readonly capacity = PlusVibeApi.capacity;
  protected base = 'https://api.plusvibe.ai/api/v1';
  protected auth = auth.header('x-api-key');

  async test(): Promise<void> {
    await this.workspaces();
  }

  async workspaces(): Promise<Workspace[]> {
    return schema.workspaces.parse(await this.get('/authenticate'));
  }

  async campaigns(): Promise<Group[]> {
    return Promise.all(
      (await this.workspaces()).map(async (workspace) => {
        const campaigns: Campaign[] = [];
        let cursor = '';

        for (let page = 0; page < pagesMax; page++) {
          const { data, has_more, next_starting_after } =
            schema.campaigns.parse(
              await this.get('/campaign/list-all', {
                workspace_id: workspace.id,
                campaign_type: 'parent',
                limit: 100,
                starting_after: cursor
              })
            );

          campaigns.push(
            ...data.map(({ id, camp_name }) => ({ id, name: camp_name }))
          );

          cursor = next_starting_after ?? '';
          if (!has_more || !cursor) break;
        }

        return { ...workspace, campaigns };
      })
    );
  }

  async add(
    { id, workspace }: { id: string; workspace: string },
    lead: Lead,
    { skipWorkspace, skipCampaign }: Options = {}
  ): Promise<Summary> {
    const response = await this.post('/lead/add', {
      workspace_id: workspace,
      campaign_id: id,
      leads: [lead],
      skip_if_in_workspace: !!skipWorkspace,
      skip_lead_in_active_pause_camp: !!skipCampaign,
      skip_lead_for_active_only_camp: false,
      resume_camp_if_completed: true,
      hubspot_sync: false,
      is_overwrite: false,
      verify_lead: false
    });

    return schema.summary.parse(response ?? {});
  }
}
