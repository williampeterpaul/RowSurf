import { z } from 'zod';

import { uuid } from '@/shared/schema';
import { content, type ToolInput } from '../shared';

const tool = z.enum(
  ['name', 'profile', 'mobile', 'job_change', 'role', 'technologies'],
  { error: 'Select a tool' }
);

/** LeadMagic's tools: one for each thing it finds, and each way it finds an email. */
export const tools: Record<
  z.infer<typeof tool>,
  { name: string; inputs: ToolInput[] }
> = {
  name: {
    name: 'Find an email by name',
    inputs: [
      {
        key: 'full_name',
        types: ['string'],
        required: true,
        description: "The person's full name",
        example: 'Ada Lovelace'
      },
      {
        key: 'domain',
        types: ['string'],
        required: false,
        description: "Their company's domain, or else give company_name",
        example: 'acme.com'
      },
      {
        key: 'company_name',
        types: ['string'],
        required: false,
        description: "Their company's name, or else give domain",
        example: 'Acme'
      }
    ]
  },
  profile: {
    name: 'Find an email by LinkedIn profile',
    inputs: [
      {
        key: 'profile_url',
        types: ['string'],
        required: true,
        description: "Their LinkedIn profile's URL or username",
        example: 'https://www.linkedin.com/in/ada'
      }
    ]
  },
  mobile: {
    name: 'Find a mobile number',
    inputs: [
      {
        key: 'profile_url',
        types: ['string'],
        required: false,
        description: "Their LinkedIn profile's URL, or else give work_email",
        example: 'https://www.linkedin.com/in/ada'
      },
      {
        key: 'work_email',
        types: ['string'],
        required: false,
        description: 'Their work email, or else give profile_url',
        example: 'ada@acme.com'
      }
    ]
  },
  job_change: {
    name: 'Check for a job change',
    inputs: [
      {
        key: 'profile_url',
        types: ['string'],
        required: true,
        description: "Their LinkedIn profile's URL or username",
        example: 'https://www.linkedin.com/in/ada'
      },
      {
        key: 'company_name',
        types: ['string'],
        required: false,
        description:
          'The company they were last known to work at, or else give company_domain',
        example: 'Acme'
      },
      {
        key: 'company_domain',
        types: ['string'],
        required: false,
        description: 'Its domain, or else give company_name',
        example: 'acme.com'
      }
    ]
  },
  role: {
    name: 'Find who holds a role',
    inputs: [
      {
        key: 'job_title',
        types: ['string'],
        required: true,
        description: 'The job title to look for',
        example: 'Head of Sales'
      },
      {
        key: 'company_domain',
        types: ['string'],
        required: false,
        description: "The company's domain, or else give company_name",
        example: 'acme.com'
      },
      {
        key: 'company_name',
        types: ['string'],
        required: false,
        description: "The company's name, or else give company_domain",
        example: 'Acme'
      }
    ]
  },
  technologies: {
    name: "List a company's technologies",
    inputs: [
      {
        key: 'company_domain',
        types: ['string'],
        required: true,
        description: "The company's domain",
        example: 'acme.com'
      }
    ]
  }
};

export const leadmagic = z.object({
  integration: uuid(
    'The LeadMagic account, by its ID from integration_list',
    'Select a LeadMagic account'
  ),
  tool: tool.describe(
    'What to find: name (an email) takes full_name with domain or company_name; profile (an email) takes profile_url; mobile takes profile_url or work_email; job_change takes profile_url with the company they were last known at, as company_name or company_domain; role takes job_title with company_domain or company_name; technologies takes company_domain'
  ),
  content
});

export type LeadMagic = z.infer<typeof leadmagic>;
