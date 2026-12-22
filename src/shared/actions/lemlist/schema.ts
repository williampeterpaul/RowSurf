import { z } from 'zod';

import { uuid } from '@/shared/schema';
import { content } from '../shared';

export const preset = [
  { key: 'email', label: 'Email' },
  { key: 'linkedinUrl', label: 'LinkedIn profile' },
  { key: 'firstName', label: 'First name' },
  { key: 'lastName', label: 'Last name' },
  { key: 'companyName', label: 'Company name' },
  { key: 'companyDomain', label: 'Company domain' },
  { key: 'jobTitle', label: 'Job title' },
  { key: 'phone', label: 'Phone' }
] as const;

export const lemlist = z.object({
  integration: uuid(
    'The Lemlist account, by its ID from integration_list',
    'Select a Lemlist account'
  ),
  campaign: z
    .string({ error: 'Select a campaign' })
    .regex(/^cam_\w+$/, 'Select a campaign')
    .describe(
      'The campaign to add each person to, by its ID from integration_query'
    ),
  deduplicate: z
    .boolean()
    .optional()
    .describe("Leave out anyone already in another of the team's campaigns"),
  content: content
    .refine(
      (pairs) =>
        pairs.some(
          ({ key, value }) => ['email', 'linkedinUrl'].includes(key) && value
        ),
      {
        message: 'Select a column for the email or the LinkedIn profile',
        path: [0, 'value']
      }
    )
    .describe(
      `Each lead field, as key, with what fills it, as a prompt reads it: ${preset
        .map(({ key }) => key)
        .join(
          ', '
        )}, then any custom variables; email or linkedinUrl needs one, such as {{field:<id>}} for a column of emails`
    )
});

export type Lemlist = z.infer<typeof lemlist>;
