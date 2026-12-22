import { unflatten } from '@/shared/util';
import type { Handler } from '@/core/actions';
import type { Capacity } from '@/core/rates/provider';
import { request } from '@/core/request/public';

import type { Webhook } from '@/shared/actions/webhook/schema';

/** Waits on the endpoint, so a failed delivery throws rather than passing for sent. */
const capacity: Capacity = {
  name: 'webhook',
  concurrent: 5,
  limits: [],
  scope: 'field'
};

const handle: Handler<Webhook> = async (_db, { endpoint }, content) => {
  const text = await request({
    method: 'POST',
    url: endpoint,
    headers: new Headers({ 'content-type': 'application/json' }),
    body: JSON.stringify(unflatten(Object.entries(content)), null, 2),
    limit: 64 * 1024,
    timeout: 30_000
  });

  if (text == null) return { value: true };

  return { value: true, metadata: { response: text.trim().slice(0, 250) } };
};

export const webhook = { capacity, handle };
