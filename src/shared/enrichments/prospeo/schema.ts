import { z } from 'zod';

import { uuid } from '@/shared/schema';
import { content, type ToolInput } from '../shared';

const tool = z.enum(['email', 'mobile', 'company'], { error: 'Select a tool' });

const person: ToolInput[] = [
  {
    key: 'full_name',
    types: ['string'],
    required: false,
    description: "The person's full name, with their company",
    example: 'Ada Lovelace'
  },
  {
    key: 'company_website',
    types: ['string'],
    required: false,
    description: "Their company's website, which matches better than its name",
    example: 'acme.com'
  },
  {
    key: 'company_name',
    types: ['string'],
    required: false,
    description: "Their company's name",
    example: 'Acme'
  },
  {
    key: 'linkedin_url',
    types: ['string'],
    required: false,
    description: "Their LinkedIn profile's URL, enough on its own",
    example: 'https://www.linkedin.com/in/ada'
  }
];

/** Prospeo's tools: one for each thing it finds. */
export const tools: Record<
  z.infer<typeof tool>,
  { name: string; inputs: ToolInput[] }
> = {
  email: {
    name: 'Find an email',
    inputs: person
  },
  mobile: {
    name: 'Find a mobile number and email',
    inputs: person
  },
  company: {
    name: 'Look up a company',
    inputs: [
      {
        key: 'company_website',
        types: ['string'],
        required: false,
        description: "The company's website",
        example: 'acme.com'
      },
      {
        key: 'company_linkedin_url',
        types: ['string'],
        required: false,
        description: "Its LinkedIn page's URL",
        example: 'https://www.linkedin.com/company/acme'
      },
      {
        key: 'company_name',
        types: ['string'],
        required: false,
        description: 'Its name, which matches worse on its own',
        example: 'Acme'
      }
    ]
  }
};

export const prospeo = z.object({
  integration: uuid(
    'The Prospeo account, by its ID from integration_list',
    'Select a Prospeo account'
  ),
  tool: tool.describe(
    'What to find: email and mobile (which finds the email too) take linkedin_url, or full_name with company_website or company_name; company takes any of company_website, company_linkedin_url and company_name. The more it has, the better it matches'
  ),
  content
});

export type Prospeo = z.infer<typeof prospeo>;
