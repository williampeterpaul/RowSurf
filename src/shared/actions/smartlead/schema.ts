import { z } from 'zod';

import { uuid } from '@/shared/schema';
import { content } from '../shared';

export const preset = [
  { key: 'email', label: 'Email' },
  { key: 'first_name', label: 'First name' },
  { key: 'last_name', label: 'Last name' },
  { key: 'company_name', label: 'Company name' },
  { key: 'website', label: 'Company website' },
  { key: 'linkedin_profile', label: 'LinkedIn profile' },
  { key: 'location', label: 'Location' },
  { key: 'phone_number', label: 'Phone' }
] as const;

export const smartlead = z.object({
  integration: uuid(
    'The Smartlead account, by its ID from integration_list',
    'Select a Smartlead account'
  ),
  campaign: z
    .string({ error: 'Select a campaign' })
    .regex(/^\d+$/, 'Select a campaign')
    .describe(
      'The campaign to add each person to, by its ID from integration_query'
    ),
  otherCampaigns: z
    .boolean()
    .optional()
    .describe("Add someone already in another of the account's campaigns too"),
  content: content
    .refine(
      (pairs) => pairs.some(({ key, value }) => key === 'email' && value),
      { message: 'Select a column for the email address', path: [0, 'value'] }
    )
    .refine((pairs) => pairs.length - preset.length <= 200, {
      message: 'Smartlead takes up to 200 custom fields'
    })
    .describe(
      `Each lead field, as key, with what fills it, as a prompt reads it: ${preset
        .map(({ key }) => key)
        .join(
          ', '
        )}, then up to 200 custom fields; email needs one, such as {{field:<id>}} for a column of emails`
    )
});

export type Smartlead = z.infer<typeof smartlead>;
