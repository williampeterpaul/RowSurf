import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/core/keys', () => ({
  keys: {
    integration: vi.fn(() => ({
      id: 3,
      token: 'key',
      limits: { concurrent: 5 }
    }))
  }
}));

import { hubspot } from '.';

const json = (body: unknown) =>
  new Response(JSON.stringify(body), {
    headers: { 'content-type': 'application/json' }
  });

const respond = (...responses: Response[]) => {
  const fetch = vi.fn();
  for (const response of responses) fetch.mockResolvedValueOnce(response);
  vi.stubGlobal('fetch', fetch);
};

const handle = (content: Record<string, unknown>, list?: string) =>
  hubspot.handle(
    null as never,
    { integration: 'i3', list, content: [] },
    content
  );

const body = (call: number) =>
  JSON.parse(vi.mocked(fetch).mock.calls[call][1]?.body as string);

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('HubSpot', () => {
  it('creates the row as a contact, every filled key a property', async () => {
    respond(json({ results: [{ id: '501', new: true }] }));

    expect(
      await handle({
        email: ' ada@example.com ',
        firstname: 'Ada',
        lastname: '',
        company: null,
        hs_lead_status: 'NEW'
      })
    ).toEqual({ value: true, metadata: { response: 'Created contact' } });

    expect(body(0).inputs).toEqual([
      {
        id: 'ada@example.com',
        idProperty: 'email',
        properties: { firstname: 'Ada', hs_lead_status: 'NEW' }
      }
    ]);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('updates a contact it already has, then adds it to the list', async () => {
    respond(
      json({ results: [{ id: '501', new: false }] }),
      json({ recordsIdsAdded: [], recordIdsMissing: [] })
    );

    expect(await handle({ email: 'ada@example.com' }, '123')).toEqual({
      value: true,
      metadata: { response: 'Updated contact' }
    });

    const [url] = vi.mocked(fetch).mock.calls[1];
    expect(new URL(String(url)).pathname).toBe(
      '/crm/v3/lists/123/memberships/add'
    );
    expect(body(1)).toEqual(['501']);
  });

  it('refuses a row without an email', async () => {
    respond(json({ results: [{ id: '501', new: true }] }));

    await expect(
      handle({ email: ' ', firstname: 'Ada' })
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    expect(fetch).not.toHaveBeenCalled();
  });
});
