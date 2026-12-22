import type { Capacity } from '@/core/rates/provider';
import { AccountApi, auth } from '@/core/vendors/account';

import {
  schema,
  type News,
  type Places,
  type Query,
  type Search
} from './types';

/** Serper's API (serper.dev): Google search results, a credit a search. */
export class SerperApi extends AccountApi {
  static readonly capacity: Capacity = {
    name: 'serper',
    concurrent: 20,
    limits: []
  };
  readonly capacity = SerperApi.capacity;
  protected base = 'https://google.serper.dev';
  protected auth = auth.header('x-api-key');

  /** Runs a search, which costs a credit. */
  async test(): Promise<void> {
    await this.search({ q: 'serper' });
  }

  /** Searches Google. */
  async search(body: Query): Promise<Search> {
    return schema.search.parse(await this.fetch('/search', body));
  }

  /** Searches Google News. */
  async news(body: Query): Promise<News> {
    return schema.news.parse(await this.fetch('/news', body));
  }

  /** Searches Google's places, such as a company's office or shop. */
  async places(body: Query): Promise<Places> {
    return schema.places.parse(await this.fetch('/places', body));
  }

  /** Runs a query: a POST that only reads, so it is retried as a GET would be. */
  private fetch(path: string, body: Query) {
    return this.request({
      url: `${this.base}${path}`,
      method: 'POST',
      body,
      idempotent: true
    });
  }
}
