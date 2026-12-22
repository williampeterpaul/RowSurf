import { BadRequest } from '@/core/errors';
import { HttpError } from '@/core/request';
import { actions, type Handler } from '@/core/actions';
import { keys } from '@/core/keys';
import { LemlistApi } from '@/core/vendors/lemlist/api';

import type { Lemlist } from '@/shared/actions/lemlist/schema';

const reasons: Record<string, string> = {
  'Lead already in the campaign': 'Skipped: already in the campaign',
  'Lead already in other campaign': 'Skipped: already in another campaign'
};

const handle: Handler<Lemlist> = async (
  db,
  { integration: id, campaign, deduplicate },
  content
) => {
  const lead = Object.fromEntries(actions.values(content));

  if (!lead.email && !lead.linkedinUrl)
    throw new BadRequest('Lemlist needs an email or a LinkedIn profile URL');

  const integration = keys.integration(db, id, 'Lemlist');

  const reason = await new LemlistApi(integration)
    .add(campaign, lead, { deduplicate })
    .catch(
      (error) =>
        (error instanceof HttpError && reasons[error.message.trim()]) ||
        actions.rethrow(db, integration.id)(error)
    );

  if (reason) return { value: false, metadata: { response: reason } };

  return { value: true };
};

export const lemlist = { capacity: LemlistApi.capacity, handle };
