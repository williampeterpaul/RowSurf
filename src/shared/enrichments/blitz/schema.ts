import { z } from 'zod';

import { uuid } from '@/shared/schema';
import { content, type ToolInput } from '../shared';

const tool = z.enum(
  ['profile', 'person', 'company', 'employee_growth', 'job_posting_growth'],
  { error: 'Select a tool' }
);

const page: ToolInput[] = [
  {
    key: 'company_linkedin_url',
    types: ['string'],
    required: true,
    description: "The company's LinkedIn page's URL",
    example: 'https://www.linkedin.com/company/acme'
  }
];

/** Blitz's tools: one for each thing it finds. */
export const tools: Record<
  z.infer<typeof tool>,
  { name: string; inputs: ToolInput[] }
> = {
  profile: {
    name: 'Find an email by LinkedIn profile',
    inputs: [
      {
        key: 'person_linkedin_url',
        types: ['string'],
        required: true,
        description: "Their LinkedIn profile's URL",
        example: 'https://www.linkedin.com/in/ada'
      }
    ]
  },
  person: {
    name: 'Find a person by work email',
    inputs: [
      {
        key: 'email',
        types: ['string'],
        required: true,
        description: 'Their work email',
        example: 'ada@acme.com'
      }
    ]
  },
  company: {
    name: "Find a company's LinkedIn page",
    inputs: [
      {
        key: 'domain',
        types: ['string'],
        required: true,
        description: "The company's domain",
        example: 'acme.com'
      }
    ]
  },
  employee_growth: {
    name: "Count a company's employees by month",
    inputs: page
  },
  job_posting_growth: {
    name: "Count a company's job postings by month",
    inputs: page
  }
};

export const blitz = z.object({
  integration: uuid(
    'The Blitz account, by its ID from integration_list',
    'Select a Blitz account'
  ),
  tool: tool.describe(
    'What to find: profile (an email) takes person_linkedin_url; person takes email; company (its LinkedIn page) takes domain; employee_growth and job_posting_growth (a count for each of 12 months) take company_linkedin_url'
  ),
  content
});

export type Blitz = z.infer<typeof blitz>;
