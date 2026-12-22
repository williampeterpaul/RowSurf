import { z } from 'zod';

import { uuid } from '@/shared/schema';
import { content, type ToolInput } from '../shared';

const tool = z.enum(['name', 'profile'], { error: 'Select a tool' });

/** Findymail's tools: one for each way it finds someone's email. */
export const tools: Record<
  z.infer<typeof tool>,
  { name: string; inputs: ToolInput[] }
> = {
  name: {
    name: 'Find an email by name',
    inputs: [
      {
        key: 'name',
        types: ['string'],
        required: true,
        description: "The person's full name",
        example: 'Ada Lovelace'
      },
      {
        key: 'domain',
        types: ['string'],
        required: true,
        description: "Their company's domain, or else its name",
        example: 'acme.com'
      }
    ]
  },
  profile: {
    name: 'Find an email by LinkedIn profile',
    inputs: [
      {
        key: 'linkedin_url',
        types: ['string'],
        required: true,
        description: "Their LinkedIn profile's URL or username",
        example: 'linkedin.com/in/ada'
      }
    ]
  }
};

export const findymail = z.object({
  integration: uuid(
    'The Findymail account, by its ID from integration_list',
    'Select a Findymail account'
  ),
  tool: tool.describe(
    'How to find the email: name takes name and domain, profile takes linkedin_url'
  ),
  content
});

export type Findymail = z.infer<typeof findymail>;
