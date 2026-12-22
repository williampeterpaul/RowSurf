import { z } from 'zod';

import { uuid } from '@/shared/schema';
import { content } from '../shared';

/** The lead fields Instantly keeps itself, first in its content; any key after them is a custom variable. */
export const preset = [
  { key: 'email', label: 'Email' },
  { key: 'first_name', label: 'First name' },
  { key: 'last_name', label: 'Last name' },
  { key: 'company_name', label: 'Company name' },
  { key: 'website', label: 'Company website' },
  { key: 'phone', label: 'Phone' }
] as const;

export const instantly = z.object({
  integration: uuid(
    'The Instantly account, by its ID from integration_list',
    'Select an Instantly account'
  ),
  campaign: uuid(
    'The campaign to add each person to, by its ID from integration_query',
    'Select a campaign'
  ),
  skipWorkspace: z
    .boolean()
    .optional()
    .describe('Leave out anyone already in the Instantly workspace'),
  skipCampaign: z
    .boolean()
    .optional()
    .describe('Leave out anyone already in the campaign'),
  content: content
    .refine(
      (pairs) => pairs.some(({ key, value }) => key === 'email' && value),
      { message: 'Select a column for the email address', path: [0, 'value'] }
    )
    .describe(
      `Each lead field, as key, with what fills it, as a prompt reads it: ${preset
        .map(({ key }) => key)
        .join(
          ', '
        )}, then any custom variable; email needs one, such as {{field:<id>}} for a column of emails`
    )
});

export type Instantly = z.infer<typeof instantly>;
