import { z } from 'zod';

import { uuid } from '@/shared/schema';
import { content, type ToolInput } from '../shared';

const tool = z.enum(['profile', 'company', 'profile_posts', 'company_posts'], {
  error: 'Select a tool'
});

const profile: ToolInput[] = [
  {
    key: 'profile',
    types: ['string'],
    required: true,
    description: "The person's LinkedIn profile, by its URL or username",
    example: 'https://www.linkedin.com/in/ada'
  }
];

const company: ToolInput[] = [
  {
    key: 'company',
    types: ['string'],
    required: true,
    description: "The company's LinkedIn page, by its URL or name in it",
    example: 'https://www.linkedin.com/company/acme'
  }
];

/** HarvestAPI's tools: one for each thing it reads on LinkedIn. */
export const tools: Record<
  z.infer<typeof tool>,
  { name: string; inputs: ToolInput[] }
> = {
  profile: {
    name: 'Read a LinkedIn profile',
    inputs: profile
  },
  company: {
    name: 'Read a LinkedIn company',
    inputs: company
  },
  profile_posts: {
    name: "Read a person's recent posts",
    inputs: profile
  },
  company_posts: {
    name: "Read a company's recent posts",
    inputs: company
  }
};

export const harvest = z.object({
  integration: uuid(
    'The HarvestAPI account, by its ID from integration_list',
    'Select a HarvestAPI account'
  ),
  tool: tool.describe(
    'What to read on LinkedIn: profile and profile_posts take profile; company and company_posts take company'
  ),
  content
});

export type Harvest = z.infer<typeof harvest>;
