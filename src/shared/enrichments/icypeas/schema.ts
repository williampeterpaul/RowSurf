import { z } from 'zod';

import { uuid } from '@/shared/schema';
import { content, type ToolInput } from '../shared';

const tool = z.enum(
  [
    'phone',
    'profile_url',
    'reverse_email',
    'company_url',
    'profile',
    'company'
  ],
  { error: 'Select a tool' }
);

/** Icypeas's tools: one for each thing it finds, and each way it finds a LinkedIn profile. */
export const tools: Record<
  z.infer<typeof tool>,
  { name: string; inputs: ToolInput[] }
> = {
  phone: {
    name: 'Find a phone number',
    inputs: [
      {
        key: 'profileUrl',
        types: ['string'],
        required: false,
        description: "Their LinkedIn profile's URL, or else give email",
        example: 'https://www.linkedin.com/in/ada'
      },
      {
        key: 'email',
        types: ['string'],
        required: false,
        description: 'Their email, used when profileUrl is blank',
        example: 'ada@acme.com'
      }
    ]
  },
  profile_url: {
    name: 'Find a LinkedIn profile by name',
    inputs: [
      {
        key: 'firstname',
        types: ['string'],
        required: true,
        description: "The person's first name",
        example: 'Ada'
      },
      {
        key: 'lastname',
        types: ['string'],
        required: true,
        description: "The person's last name",
        example: 'Lovelace'
      },
      {
        key: 'companyOrDomain',
        types: ['string'],
        required: false,
        description: "Their company's name or domain, or else give jobTitle",
        example: 'acme.com'
      },
      {
        key: 'jobTitle',
        types: ['string'],
        required: false,
        description: 'Their job title, or else give companyOrDomain',
        example: 'Head of Sales'
      }
    ]
  },
  reverse_email: {
    name: 'Find a LinkedIn profile by work email',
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
  company_url: {
    name: "Find a company's LinkedIn page",
    inputs: [
      {
        key: 'companyOrDomain',
        types: ['string'],
        required: true,
        description: "The company's name or domain",
        example: 'acme.com'
      }
    ]
  },
  profile: {
    name: 'Read a LinkedIn profile',
    inputs: [
      {
        key: 'url',
        types: ['string'],
        required: true,
        description: "Their LinkedIn profile's URL",
        example: 'https://www.linkedin.com/in/ada'
      }
    ]
  },
  company: {
    name: 'Read a LinkedIn company',
    inputs: [
      {
        key: 'url',
        types: ['string'],
        required: true,
        description: "The company's LinkedIn page's URL",
        example: 'https://www.linkedin.com/company/acme'
      }
    ]
  }
};

export const icypeas = z.object({
  integration: uuid(
    'The Icypeas account, by its ID from integration_list',
    'Select an Icypeas account'
  ),
  tool: tool.describe(
    'What to find: phone takes profileUrl or email; profile_url (a LinkedIn profile) takes firstname and lastname with companyOrDomain or jobTitle; reverse_email (a LinkedIn profile) takes email; company_url (its LinkedIn page) takes companyOrDomain; profile and company, read from LinkedIn, take url'
  ),
  content
});

export type Icypeas = z.infer<typeof icypeas>;
