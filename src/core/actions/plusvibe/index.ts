import { BadRequest } from '@/core/errors';
import { actions, type Handler } from '@/core/actions';
import { keys } from '@/core/keys';
import { PlusVibeApi } from '@/core/vendors/plusvibe/api';

import { preset, type PlusVibe } from '@/shared/actions/plusvibe/schema';

const lookup = new Set<string>(preset.map(({ key }) => key));

const handle: Handler<PlusVibe> = async (
  db,
  { integration: id, campaign, skipWorkspace, skipCampaign },
  content
) => {
  const values = actions.values(content);

  const lead = Object.fromEntries(values.filter(([key]) => lookup.has(key)));
  const variables = Object.fromEntries(
    values.filter(([key]) => !lookup.has(key))
  );

  if (!lead.email) throw new BadRequest('PlusVibe needs an email address');

  const integration = keys.integration(db, id, 'PlusVibe');

  const summary = await new PlusVibeApi(integration)
    .add(
      campaign,
      {
        ...lead,
        ...(Object.keys(variables).length && { custom_variables: variables })
      },
      { skipWorkspace, skipCampaign }
    )
    .catch(actions.rethrow(db, integration.id));

  if (!summary.leads_uploaded)
    return {
      value: false,
      metadata: {
        response: summary.overflowed_lead_count
          ? "Skipped: the plan's lead limit is reached"
          : summary.invalid_email_count
          ? 'Skipped: invalid email'
          : summary.already_in_campaign
          ? 'Skipped: already in the campaign'
          : summary.skipped
          ? 'Skipped: already in the workspace or another campaign'
          : 'Skipped by PlusVibe'
      }
    };

  return { value: true };
};

export const plusvibe = { capacity: PlusVibeApi.capacity, handle };
