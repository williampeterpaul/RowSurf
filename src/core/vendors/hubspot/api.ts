import { BadRequest } from '@/core/errors';
import { Limit } from '@/core/rates/limit';
import type { Capacity } from '@/core/rates/provider';
import { AccountApi, auth } from '@/core/vendors/account';
import { schema, type Contact, type List } from './types';

const pagesMax = 5;

export class HubSpotApi extends AccountApi {
  static readonly capacity: Capacity = {
    name: 'hubspot',
    concurrent: 5,
    limits: [new Limit(9, 1_000, 'hubspot:rps')]
  };
  readonly capacity = HubSpotApi.capacity;
  protected base = 'https://api.hubapi.com';
  protected auth = auth.bearer;

  async test(): Promise<void> {
    await this.get('/crm/v3/objects/contacts', { limit: 1 });
  }

  async lists(): Promise<List[]> {
    const lists: List[] = [];
    let offset = 0;

    for (let page = 0; page < pagesMax; page++) {
      const body = schema.lists.parse(
        await this.post('/crm/v3/lists/search', {
          objectTypeId: '0-1',
          processingTypes: ['MANUAL', 'SNAPSHOT'],
          additionalProperties: [],
          count: 500,
          offset
        })
      );

      lists.push(...body.lists);

      offset = body.offset;
      if (!body.hasMore) break;
    }

    return lists;
  }

  async upsert(
    email: string,
    properties: Record<string, string>
  ): Promise<Contact> {
    const response = await this.post('/crm/v3/objects/contacts/batch/upsert', {
      inputs: [{ id: email, idProperty: 'email', properties }]
    });

    const { results, errors } = schema.upsert.parse(response);

    if (!results[0])
      throw new BadRequest(errors[0]?.message ?? 'HubSpot saved no contact');

    return results[0];
  }

  async add(list: string, contact: string): Promise<void> {
    await this.put(
      `/crm/v3/lists/${encodeURIComponent(list)}/memberships/add`,
      [contact]
    );
  }
}
