import { BadRequest } from '@/core/errors';
import { actions, type Handler } from '@/core/actions';
import { keys } from '@/core/keys';
import { InstantlyApi } from '@/core/vendors/instantly/api';

import { preset, type Instantly } from '@/shared/actions/instantly/schema';

const lookup = new Set<string>(preset.map(({ key }) => key));

/** Adds the row to a campaign as a lead, its unknown keys as custom variables. */
const handle: Handler<Instantly> = async (
  db,
  { integration: id, campaign, skipWorkspace, skipCampaign },
  content
) => {
  const values = actions.values(content);

  const lead = Object.fromEntries(values.filter(([key]) => lookup.has(key)));
  const variables = Object.fromEntries(
    values.filter(([key]) => !lookup.has(key))
  );

  if (!lead.email) throw new BadRequest('Instantly needs an email address');

  const integration = keys.integration(db, id, 'Instantly');

  const summary = await new InstantlyApi(integration)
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
        response: summary.invalid_email_count
          ? 'Skipped: invalid email'
          : summary.in_blocklist
          ? 'Skipped: email is on the blocklist'
          : summary.duplicated_leads
          ? 'Skipped: already in the campaign'
          : summary.skipped_count
          ? 'Skipped: already a lead'
          : 'Skipped by Instantly'
      }
    };

  return { value: true, metadata: { response: summary.created_leads[0]?.id } };
};

export const instantly = { capacity: InstantlyApi.capacity, handle };
