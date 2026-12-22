import { z } from 'zod';

import { content, endpoint } from '../shared';

/** POSTs each row as JSON, a key to the value of each column picked or text typed. */
export const webhook = z.object({
  endpoint,
  content: content.refine(
    (pairs) => pairs.length > 0,
    'An action needs at least one key'
  )
});

export type Webhook = z.infer<typeof webhook>;
