import { BadRequest } from '@/core/errors';
import { actions, type Handler } from '@/core/actions';
import { keys } from '@/core/keys';
import { SmartleadApi } from '@/core/vendors/smartlead/api';

import { preset, type Smartlead } from '@/shared/actions/smartlead/schema';

const lookup = new Set<string>(preset.map(({ key }) => key));

const handle: Handler<Smartlead> = async (
  db,
  { integration: id, campaign, otherCampaigns },
  content
) => {
  const values = actions.values(content);

  const lead = Object.fromEntries(values.filter(([key]) => lookup.has(key)));
  const customFields = Object.fromEntries(
    values.filter(([key]) => !lookup.has(key))
  );

  if (!lead.email) throw new BadRequest('Smartlead needs an email address');

  const integration = keys.integration(db, id, 'Smartlead');

  const summary = await new SmartleadApi(integration)
    .add(
      campaign,
      {
        ...lead,
        ...(Object.keys(customFields).length && { custom_fields: customFields })
      },
      { otherCampaigns }
    )
    .catch(actions.rethrow(db, integration.id));

  if (!summary.upload_count && !summary.added_count)
    return {
      value: false,
      metadata: {
        response: summary.is_lead_limit_exhausted
          ? "Skipped: the account's lead limit is reached"
          : summary.invalid_email_count
          ? 'Skipped: invalid email'
          : summary.block_count
          ? 'Skipped: email is on the block list'
          : summary.bounce_count
          ? 'Skipped: email has bounced before'
          : summary.unsubscribed_leads
          ? 'Skipped: lead has unsubscribed'
          : summary.already_added_to_campaign
          ? 'Skipped: already in the campaign'
          : summary.duplicate_count
          ? 'Skipped: already in another campaign'
          : 'Skipped by Smartlead'
      }
    };

  return { value: true };
};

export const smartlead = { capacity: SmartleadApi.capacity, handle };
