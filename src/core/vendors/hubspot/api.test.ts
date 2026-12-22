import { afterEach, describe, expect, it, vi } from 'vitest';

import type Integration from '@/shared/entities/integration';

import { HubSpotApi } from './api';
import { id } from '@/shared/testing/id';

const account = new HubSpotApi({
  id: id(3),
  token: 'key',
  limits: { concurrent: 5 }
} as Integration);

const respond = (...bodies: unknown[]) => {
  const fetch = vi.fn();
  for (const body of bodies)
    fetch.mockResolvedValueOnce(
      new Response(JSON.stringify(body), {
        status: 200,
        headers: { 'content-type': 'application/json' }
      })
    );
  vi.stubGlobal('fetch', fetch);
};

const request = (call = 0) => {
  const [url, init] = vi.mocked(fetch).mock.calls[call];
  return {
    url: new URL(String(url)),
    headers: new Headers(init?.headers),
    init,
    body: init?.body && JSON.parse(init.body as string)
  };
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('HubSpot', () => {
  it('checks its token as a bearer token on a contact read', async () => {
    respond({ results: [] });

    await account.test();

    const { url, headers } = request();
    expect(url.origin + url.pathname).toBe(
      'https://api.hubapi.com/crm/v3/objects/contacts'
    );
    expect(url.searchParams.get('limit')).toBe('1');
    expect(headers.get('authorization')).toBe('Bearer key');
  });

  it('lists the static contact lists page by page, by their list IDs', async () => {
    respond(
      {
        lists: [{ listId: '123', name: 'Warm', processingType: 'MANUAL' }],
        hasMore: true,
        offset: 1,
        total: 2
      },
      {
        lists: [{ listId: 456, name: 'Event', processingType: 'SNAPSHOT' }],
        hasMore: false,
        offset: 2,
        total: 2
      }
    );

    expect(await account.lists()).toEqual([
      { id: '123', name: 'Warm' },
      { id: '456', name: 'Event' }
    ]);

    expect(request(0).url.pathname).toBe('/crm/v3/lists/search');
    expect(request(0).body).toEqual({
      objectTypeId: '0-1',
      processingTypes: ['MANUAL', 'SNAPSHOT'],
      additionalProperties: [],
      count: 500,
      offset: 0
    });
    expect(request(1).body).toMatchObject({ offset: 1 });
  });

  it('creates or updates a contact by its email', async () => {
    respond({ status: 'COMPLETE', results: [{ id: '501', new: true }] });

    expect(
      await account.upsert('ada@example.com', { firstname: 'Ada' })
    ).toEqual({ id: '501', new: true });

    const { url, init, body } = request();
    expect(url.pathname).toBe('/crm/v3/objects/contacts/batch/upsert');
    expect(init?.method).toBe('POST');
    expect(body).toEqual({
      inputs: [
        {
          id: 'ada@example.com',
          idProperty: 'email',
          properties: { firstname: 'Ada' }
        }
      ]
    });
  });

  it("fails a contact HubSpot couldn't save with HubSpot's reason", async () => {
    respond({
      status: 'COMPLETE',
      results: [],
      numErrors: 1,
      errors: [{ message: 'Property "fit" does not exist' }]
    });

    await expect(
      account.upsert('ada@example.com', { fit: '8' })
    ).rejects.toMatchObject({
      code: 'BAD_REQUEST',
      message: 'Property "fit" does not exist'
    });
  });

  it('adds a contact to a list', async () => {
    respond({ recordsIdsAdded: ['501'], recordIdsMissing: [] });

    await account.add('123', '501');

    const { url, init, body } = request();
    expect(url.pathname).toBe('/crm/v3/lists/123/memberships/add');
    expect(init?.method).toBe('PUT');
    expect(body).toEqual(['501']);
  });
});
