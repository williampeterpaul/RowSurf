import type { Capacity } from '@/core/rates/provider';
import type { Params } from '@/core/request';
import { AccountApi, auth } from '@/core/vendors/account';

import { schema, type Search, type Tool } from './types';

/** Treg's API (treg.to/integrate.md): a catalog of many providers' tools behind one key, billed by the call. */
export class TregApi extends AccountApi {
  static readonly capacity: Capacity = {
    name: 'treg',
    concurrent: 5,
    limits: []
  };
  readonly capacity = TregApi.capacity;
  protected base = 'https://treg.to';
  protected auth = auth.header('x-treg-token');
  // Treg gives a tool's provider three minutes to respond, so the timeout is longer than that.
  protected timeout = 200_000;

  /** Reads the key's usage today, which costs nothing. */
  async test(): Promise<void> {
    await this.get('/usage/me');
  }

  readonly catalog = {
    /** Searches for the tools that do what the query says, best match first. */
    search: async (query: string): Promise<Search> =>
      schema.search.parse(
        await this.get('/catalog/search', { q: query, limit: 50 })
      ),
    /** Reads a tool by its ID, with its inputs. */
    get: async (id: string): Promise<Tool> =>
      schema.tool.parse(
        await this.get(`/catalog/endpoints/${encodeURIComponent(id)}`)
      )
  };

  /** Calls a tool by its catalog ID, with the method and input its catalog entry gives: the provider's own response or, from a tool Treg routes, its `output` beside the `raw` response. */
  async call(
    id: string,
    {
      method,
      params,
      body
    }: {
      method: string;
      params: Params;
      body?: Record<string, unknown> | unknown[];
    }
  ): Promise<unknown> {
    return this.request({
      url: `${this.base}/call/${encodeURIComponent(id)}`,
      method,
      params,
      body
    });
  }
}
