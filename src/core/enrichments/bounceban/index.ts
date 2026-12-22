import { enrichments, type Handler } from '@/core/enrichments';
import { keys } from '@/core/keys';
import { BounceBanApi } from '@/core/vendors/bounceban/api';

import { inputs, type BounceBan } from '@/shared/enrichments/bounceban/schema';

/** Verifies the row's email: its status, in BounceBan's words, and its score. */
const handle: Handler<BounceBan> = async (db, { integration: id }, content) => {
  const api = new BounceBanApi(keys.integration(db, id, 'BounceBan'));
  const { email } = enrichments.values(inputs, content) as { email: string };

  const { result, score } = await api.verify(email);

  return { value: { status: result, score } };
};

export const bounceban = { capacity: BounceBanApi.capacity, handle };
