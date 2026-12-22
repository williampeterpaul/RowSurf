import { enrichments, type Handler } from '@/core/enrichments';
import { keys } from '@/core/keys';
import { NeverBounceApi } from '@/core/vendors/neverbounce/api';

import {
  inputs,
  type NeverBounce
} from '@/shared/enrichments/neverbounce/schema';

/** Verifies the row's email: its status, in NeverBounce's words. */
const handle: Handler<NeverBounce> = async (
  db,
  { integration: id },
  content
) => {
  const api = new NeverBounceApi(keys.integration(db, id, 'NeverBounce'));
  const { email } = enrichments.values(inputs, content) as { email: string };

  const { result } = await api.check(email);

  return { value: { status: result } };
};

export const neverbounce = { capacity: NeverBounceApi.capacity, handle };
