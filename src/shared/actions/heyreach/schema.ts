import { z } from 'zod';

import { uuid } from '@/shared/schema';
import { content } from '../shared';

export const preset = [
  { key: 'profileUrl', label: 'LinkedIn profile' },
  { key: 'firstName', label: 'First name' },
  { key: 'lastName', label: 'Last name' },
  { key: 'emailAddress', label: 'Email' },
  { key: 'companyName', label: 'Company name' },
  { key: 'position', label: 'Position' },
  { key: 'location', label: 'Location' },
  { key: 'summary', label: 'Headline' },
  { key: 'about', label: 'About' }
] as const;

const keys: string[] = preset.map(({ key }) => key);

export const heyreach = z.object({
  integration: uuid(
    'The HeyReach account, by its ID from integration_list',
    'Select a HeyReach account'
  ),
  campaign: z
    .string({ error: 'Select a campaign' })
    .regex(/^\d+$/, 'Select a campaign')
    .describe(
      'The campaign to add each person to, by its ID from integration_query'
    ),
  content: content
    .refine(
      (pairs) => pairs.some(({ key, value }) => key === 'profileUrl' && value),
      {
        message: 'Select a column for the LinkedIn profile',
        path: [0, 'value']
      }
    )
    .superRefine((pairs, ctx) =>
      pairs.forEach(({ key }, i) => {
        if (key && !keys.includes(key) && !/^\w+$/.test(key))
          ctx.addIssue({
            code: 'custom',
            message: 'Use only letters, numbers and underscores',
            path: [i, 'key']
          });
      })
    )
    .describe(
      `Each lead field, as key, with what fills it, as a prompt reads it: ${keys.join(
        ', '
      )}, then any custom fields, each named in letters, numbers and underscores; profileUrl needs one, such as {{field:<id>}} for a column of LinkedIn URLs`
    )
});

export type HeyReach = z.infer<typeof heyreach>;
