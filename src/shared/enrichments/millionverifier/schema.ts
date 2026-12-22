import { z } from 'zod';

import { uuid } from '@/shared/schema';
import { content, type ToolInput } from '../shared';

export const inputs: ToolInput[] = [
  {
    key: 'email',
    types: ['string'],
    required: true,
    description: 'The email address to verify',
    example: 'ada@acme.com'
  }
];

export const millionverifier = z.object({
  integration: uuid(
    'The MillionVerifier account, by its ID from integration_list',
    'Select a MillionVerifier account'
  ),
  content: content.describe(
    'The email address to verify, with email as its key and what fills it as its value, such as {{field:<id>}} for a column of emails'
  )
});

export type MillionVerifier = z.infer<typeof millionverifier>;
