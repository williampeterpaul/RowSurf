import { z } from 'zod';

import { isWebUrl, prependHttps } from '@/shared/util';

/** Flags each key a pair before it already took. */
export const checkUniqueKeys = (
  pairs: { key: string }[],
  ctx: z.RefinementCtx
) =>
  pairs.forEach(({ key }, i) => {
    if (pairs.slice(0, i).some((pair) => pair.key === key))
      ctx.addIssue({
        code: 'custom',
        message: 'Already used',
        path: [i, 'key']
      });
  });

/** A key to each column picked or text typed, as a list so a blank or repeated key is caught rather than lost. */
export const content = z
  .array(
    z.object({
      key: z.string().trim().min(1, 'Name every key').max(100),
      value: z.string().max(2000)
    }),
    { error: 'An action needs at least one key' }
  )
  .superRefine(checkUniqueKeys)
  .describe(
    'Each key to send, with what fills it: text, or what a prompt reads in braces, such as {{field:<id>}}; a key with dots, such as company.name, sends a nested object'
  );

export type Pair = z.infer<typeof content>[number];

/** A URL on the web, taken without its protocol as https. */
export const endpoint = z
  .preprocess(
    (value) => (typeof value === 'string' ? prependHttps(value.trim()) : value),
    z
      .string({ error: 'Enter a valid URL' })
      .refine(isWebUrl, 'Enter a valid URL')
  )
  .describe('The target URL');
