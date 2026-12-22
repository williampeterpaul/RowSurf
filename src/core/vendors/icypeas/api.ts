import { BadRequest } from '@/core/errors';
import { Limit } from '@/core/rates/limit';
import type { Capacity } from '@/core/rates/provider';
import { AccountApi, auth } from '@/core/vendors/account';

import {
  schema,
  type Company,
  type Item,
  type Phones,
  type Profile,
  type Url
} from './types';

/** The body when Icypeas took the request, or else why it refused it, which it also reports in a 200. */
const ensureSuccess = (
  body: {
    success?: boolean;
    validationErrors?: { field?: string; message?: string }[];
  } | null
) => {
  if (body?.success !== false) return body;

  throw new BadRequest(
    body.validationErrors
      ?.map(({ field, message }) => [field, message].filter(Boolean).join(': '))
      .join(', ') || 'Icypeas could not run this, so try it again'
  );
};

/** Icypeas's API (api-doc.icypeas.com): finds people's emails, phone numbers and LinkedIn profiles, and reads profiles and company pages, charged only when it finds something. Its email searches run in the background; the rest respond with what they find. */
export class IcypeasApi extends AccountApi {
  static readonly capacity: Capacity = {
    name: 'icypeas',
    concurrent: 5,
    limits: [new Limit(10, 1_000, 'icypeas:rps')]
  };
  readonly capacity = IcypeasApi.capacity;
  protected base = 'https://app.icypeas.com/api';
  protected auth = auth.header('authorization');

  /** Reads the newest search, which costs nothing. */
  async test(): Promise<void> {
    ensureSuccess(await this.fetch({ mode: 'single', limit: 1 }));
  }

  readonly email = {
    /** Starts a search for someone's email by their name and their company's domain or name: its ID, to read it by. */
    search: async (body: {
      firstname: string;
      lastname: string;
      domainOrCompany: string;
    }): Promise<string> =>
      schema.search.parse(ensureSuccess(await this.post('/email-search', body)))
        .item._id,
    /** Finds the LinkedIn profile of the person behind a work email. */
    reverseLookup: async (email: string): Promise<Url> =>
      schema.url.parse(
        ensureSuccess(await this.post('/reverse-email-lookup', { email }))
      )
  };

  readonly phone = {
    /** Finds someone's phone numbers by their LinkedIn profile or their email, but not both. */
    search: async (
      body: { profileUrl: string } | { email: string }
    ): Promise<Phones> =>
      schema.phones.parse(
        ensureSuccess(await this.post('/sync/phone-search', body))
      )
  };

  readonly urlSearch = {
    /** Finds someone's LinkedIn profile by their name and their company or job title. */
    profile: async (body: {
      firstname: string;
      lastname: string;
      companyOrDomain?: string;
      jobTitle?: string;
    }): Promise<Url> =>
      schema.url.parse(
        ensureSuccess(await this.post('/url-search/profile', body))
      ),
    /** Finds a company's LinkedIn page by its name or domain. */
    company: async (companyOrDomain: string): Promise<Url> =>
      schema.url.parse(
        ensureSuccess(
          await this.post('/url-search/company', { companyOrDomain })
        )
      )
  };

  readonly scrape = {
    /** Reads a LinkedIn profile by its URL. */
    profile: async (url: string): Promise<Profile> =>
      schema.profile.parse(
        ensureSuccess(await this.get('/scrape/profile', { url }))
      ),
    /** Reads a company's LinkedIn page by its URL. */
    company: async (url: string): Promise<Company> =>
      schema.company.parse(
        ensureSuccess(await this.get('/scrape/company', { url }))
      )
  };

  /** Reads a search: its status and, once it is done, what it found. Icypeas takes 30 reads a minute. */
  async read(id: string): Promise<Item> {
    return schema.result.parse(ensureSuccess(await this.fetch({ id })))
      .items[0];
  }

  /** Reads searches, by ID or the newest of a mode: a POST that only reads, so it is retried as a GET would be. */
  private fetch(body: Record<string, unknown>) {
    return this.request({
      url: `${this.base}/bulk-single-searchs/read`,
      method: 'POST',
      body,
      idempotent: true
    });
  }
}
