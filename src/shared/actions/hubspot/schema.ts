import { z } from 'zod';

import { uuid } from '@/shared/schema';
import { content } from '../shared';

export const preset = [
  { key: 'email', label: 'Email' },
  { key: 'firstname', label: 'First name' },
  { key: 'lastname', label: 'Last name' },
  { key: 'company', label: 'Company name' },
  { key: 'jobtitle', label: 'Job title' },
  { key: 'website', label: 'Website' },
  { key: 'phone', label: 'Phone' }
] as const;

export const hubspot = z.object({
  integration: uuid(
    'The HubSpot account, by its ID from integration_list',
    'Select a HubSpot account'
  ),
  list: z
    .string()
    .regex(/^\d+$/, 'Select a list')
    .nullish()
    .describe(
      'A static list to add each contact to, by its ID from integration_query, or null for none'
    ),
  content: content
    .refine(
      (pairs) => pairs.some(({ key, value }) => key === 'email' && value),
      { message: 'Select a column for the email address', path: [0, 'value'] }
    )
    .describe(
      `Each contact property, by its internal name, as key, with what fills it, as a prompt reads it: ${preset
        .map(({ key }) => key)
        .join(
          ', '
        )}, then any other property the account has; email needs one, such as {{field:<id>}} for a column of emails`
    )
});

export type HubSpot = z.infer<typeof hubspot>;
