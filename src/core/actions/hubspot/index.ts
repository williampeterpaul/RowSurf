import { BadRequest } from '@/core/errors';
import { actions, type Handler } from '@/core/actions';
import { keys } from '@/core/keys';
import { HubSpotApi } from '@/core/vendors/hubspot/api';

import type { HubSpot } from '@/shared/actions/hubspot/schema';

const handle: Handler<HubSpot> = async (
  db,
  { integration: id, list },
  content
) => {
  const { email, ...properties } = Object.fromEntries(actions.values(content));

  if (!email) throw new BadRequest('HubSpot needs an email address');

  const integration = keys.integration(db, id, 'HubSpot');
  const api = new HubSpotApi(integration);

  const contact = await api
    .upsert(email, properties)
    .then(async (contact) => {
      if (list) await api.add(list, contact.id);
      return contact;
    })
    .catch(actions.rethrow(db, integration.id));

  return {
    value: true,
    metadata: { response: contact.new ? 'Created contact' : 'Updated contact' }
  };
};

export const hubspot = { capacity: HubSpotApi.capacity, handle };
