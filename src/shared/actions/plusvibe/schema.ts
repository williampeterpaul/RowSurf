import { z } from 'zod';

import { uuid } from '@/shared/schema';
import { content } from '../shared';

export const preset = [
  { key: 'email', label: 'Email' },
  { key: 'first_name', label: 'First name' },
  { key: 'last_name', label: 'Last name' },
  { key: 'company_name', label: 'Company name' },
  { key: 'company_website', label: 'Company website' },
  { key: 'linkedin_person_url', label: 'LinkedIn profile' },
  { key: 'country', label: 'Country' },
  { key: 'phone_number', label: 'Phone' }
] as const;

export const plusvibe = z.object({
  integration: uuid(
    'The PlusVibe account, by its ID from integration_list',
    'Select a PlusVibe account'
  ),
  campaign: z
    .object(
      {
        id: z.string({ error: 'Select a campaign' }).min(1),
        workspace: z.string({ error: 'Select a campaign' }).min(1)
      },
      { error: 'Select a campaign' }
    )
    .describe(
      "The campaign to add each person to: its ID and its workspace's ID, from integration_query"
    ),
  skipWorkspace: z
    .boolean()
    .optional()
    .describe('Leave out anyone already in the workspace'),
  skipCampaign: z
    .boolean()
    .optional()
    .describe('Leave out anyone already in an active or paused campaign'),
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
        )}, then any custom variables; email needs one, such as {{field:<id>}} for a column of emails`
    )
});

export type PlusVibe = z.infer<typeof plusvibe>;
