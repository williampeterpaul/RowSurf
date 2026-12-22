import { enrichments, type Handler } from '@/core/enrichments';
import { keys } from '@/core/keys';
import { MillionVerifierApi } from '@/core/vendors/millionverifier/api';

import {
  inputs,
  type MillionVerifier
} from '@/shared/enrichments/millionverifier/schema';

/** Verifies the row's email: its status, in MillionVerifier's words. */
const handle: Handler<MillionVerifier> = async (
  db,
  { integration: id },
  content
) => {
  const api = new MillionVerifierApi(
    keys.integration(db, id, 'MillionVerifier')
  );
  const { email } = enrichments.values(inputs, content) as { email: string };

  const { result } = await api.check(email);

  return { value: { status: result } };
};

export const millionverifier = {
  capacity: MillionVerifierApi.capacity,
  handle
};
