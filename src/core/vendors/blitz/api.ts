import type { Capacity } from '@/core/rates/provider';
import { AccountApi, auth } from '@/core/vendors/account';

import {
  schema,
  type Email,
  type Growth,
  type Page,
  type Person
} from './types';

/** Blitz's API (docs.blitz-api.ai): people and companies on LinkedIn, a record each only when it finds something. */
export class BlitzApi extends AccountApi {
  static readonly capacity: Capacity = {
    name: 'blitz',
    concurrent: 5,
    limits: []
  };
  readonly capacity = BlitzApi.capacity;
  protected base = 'https://api.blitz-api.ai/v2';
  protected auth = auth.header('x-api-key');

  /** Reads the key's details, which costs nothing. */
  async test(): Promise<void> {
    await this.get('/account/key-info');
  }

  readonly enrichment = {
    /** Finds someone's work email by their LinkedIn profile URL. */
    email: async (body: { person_linkedin_url: string }): Promise<Email> =>
      schema.email.parse(await this.post('/enrichment/email', body)),
    /** Finds the person behind a work email. */
    emailToPerson: async (body: { email: string }): Promise<Person> =>
      schema.person.parse(await this.post('/enrichment/email-to-person', body)),
    /** Finds a company's LinkedIn page by its website's domain. */
    domainToLinkedin: async (body: { domain: string }): Promise<Page> =>
      schema.page.parse(await this.post('/enrichment/domain-to-linkedin', body))
  };

  readonly signal = {
    /** Counts a company's employees at the end of each of 12 months, by its LinkedIn page. */
    employeeGrowth: async (body: {
      company_linkedin_url: string;
    }): Promise<Growth> =>
      schema.growth.parse(
        await this.post('/signal/company-employee-growth', body)
      ),
    /** Counts the jobs a company posted in each of the last 12 months, by its LinkedIn page. */
    jobPostingGrowth: async (body: {
      company_linkedin_url: string;
    }): Promise<Growth> =>
      schema.growth.parse(
        await this.post('/signal/company-job-posting-growth', body)
      )
  };
}
