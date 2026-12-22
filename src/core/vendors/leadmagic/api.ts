import type { Capacity } from '@/core/rates/provider';
import { AccountApi, auth } from '@/core/vendors/account';

import {
  schema,
  type Email,
  type JobChange,
  type Mobile,
  type Role,
  type Technographics
} from './types';

/** LeadMagic's API (leadmagic.io/docs): finds people's work emails, mobile numbers and jobs, and companies' technologies, charged only when it finds something. */
export class LeadMagicApi extends AccountApi {
  static readonly capacity: Capacity = {
    name: 'leadmagic',
    concurrent: 5,
    limits: []
  };
  readonly capacity = LeadMagicApi.capacity;
  protected base = 'https://api.leadmagic.io/v1';
  protected auth = auth.header('x-api-key');

  /** Reads the account's credits, which costs nothing. */
  async test(): Promise<void> {
    await this.get('/credits');
  }

  readonly people = {
    /** Finds someone's work email by their name and their company's domain or name, or by their LinkedIn profile. */
    email: async (body: {
      first_name?: string;
      last_name?: string;
      full_name?: string;
      domain?: string;
      company_name?: string;
      profile_url?: string;
    }): Promise<Email> =>
      schema.email.parse(await this.post('/people/email-finder', body)),
    /** Finds someone's mobile number by their LinkedIn profile, or their work or personal email. */
    mobile: async (body: {
      profile_url?: string;
      work_email?: string;
      personal_email?: string;
    }): Promise<Mobile> =>
      schema.mobile.parse(await this.post('/people/mobile-finder', body)),
    /** Checks whether someone still works at a company, by their LinkedIn profile and the company's name or domain. */
    jobChange: async (body: {
      profile_url: string;
      company_name?: string;
      company_domain?: string;
    }): Promise<JobChange> =>
      schema.jobChange.parse(
        await this.post('/people/job-change-detector', body)
      ),
    /** Finds who holds a job title at a company, by its name or domain. */
    role: async (body: {
      job_title: string;
      company_name?: string;
      company_domain?: string;
    }): Promise<Role> =>
      schema.role.parse(await this.post('/people/role-finder', body))
  };

  readonly companies = {
    /** Lists the technologies a company uses, by its domain. */
    technographics: async (body: {
      company_domain: string;
    }): Promise<Technographics> =>
      schema.technographics.parse(
        await this.post('/companies/technographics', body)
      )
  };
}
