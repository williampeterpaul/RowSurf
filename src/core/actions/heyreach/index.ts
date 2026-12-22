import { BadRequest } from '@/core/errors';
import { actions, type Handler } from '@/core/actions';
import { keys } from '@/core/keys';
import { HeyReachApi } from '@/core/vendors/heyreach/api';

import { preset, type HeyReach } from '@/shared/actions/heyreach/schema';

const lookup = new Set<string>(preset.map(({ key }) => key));

const handle: Handler<HeyReach> = async (
  db,
  { integration: id, campaign },
  content
) => {
  const values = actions.values(content);

  const lead = Object.fromEntries(values.filter(([key]) => lookup.has(key)));
  const customFields = values
    .filter(([key]) => !lookup.has(key))
    .map(([name, value]) => ({ name, value }));

  if (!lead.profileUrl)
    throw new BadRequest('HeyReach needs a LinkedIn profile URL');

  const integration = keys.integration(db, id, 'HeyReach');

  const summary = await new HeyReachApi(integration)
    .add(campaign, {
      ...lead,
      ...(customFields.length && { customUserFields: customFields })
    })
    .catch(actions.rethrow(db, integration.id));

  if (!summary.addedLeadsCount)
    return {
      value: false,
      metadata: {
        response: summary.updatedLeadsCount
          ? 'Skipped: already in the campaign'
          : 'Skipped by HeyReach'
      }
    };

  return { value: true };
};

export const heyreach = { capacity: HeyReachApi.capacity, handle };
