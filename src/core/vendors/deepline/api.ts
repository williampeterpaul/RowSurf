import type { Capacity } from '@/core/rates/provider';
import { AccountApi, auth } from '@/core/vendors/account';

import { schema, type Execution, type Search, type Tool } from './types';

/** Deepline's API (deepline.com/docs/api-reference): many providers' tools behind one key, billed by the call. */
export class DeeplineApi extends AccountApi {
  static readonly capacity: Capacity = {
    name: 'deepline',
    concurrent: 5,
    limits: []
  };
  readonly capacity = DeeplineApi.capacity;
  protected base = 'https://code.deepline.com/api/v2';
  protected auth = auth.bearer;

  /** Reads the organization's balance, which costs nothing. */
  async test(): Promise<void> {
    await this.get('/billing/balance');
  }

  readonly catalog = {
    /** Searches for the tools that do what the query says, best match first. */
    search: async (query: string): Promise<Search> =>
      schema.search.parse(
        await this.get('/tools/search', { q: query, limit: 50 })
      ),
    /** Reads a tool by its ID, with its inputs. */
    get: async (id: string): Promise<Tool> =>
      schema.tool.parse(
        await this.get(`/integrations/${encodeURIComponent(id)}/get`)
      )
  };

  /** Executes a tool by its ID, with the input its schema takes. */
  async execute(
    id: string,
    payload: Record<string, unknown>
  ): Promise<Execution> {
    return schema.execution.parse(
      await this.post(`/integrations/${encodeURIComponent(id)}/execute`, {
        payload
      })
    );
  }
}
