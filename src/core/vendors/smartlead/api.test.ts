import { afterEach, describe, expect, it, vi } from 'vitest';

import type Integration from '@/shared/entities/integration';

import { SmartleadApi } from './api';
import { id } from '@/shared/testing/id';

const account = new SmartleadApi({
  id: id(3),
  token: 'key',
  limits: { concurrent: 5 }
} as Integration);

const respond = (body: unknown, status = 200) =>
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async () =>
        new Response(JSON.stringify(body), {
          status,
          headers: { 'content-type': 'application/json' }
        })
    )
  );

const request = () => {
  const [url, init] = vi.mocked(fetch).mock.calls[0];
  return { url: new URL(String(url)), init };
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Smartlead', () => {
  it('lists campaigns with its key in the query, ids as text', async () => {
    respond([
      { id: 2710262, name: 'One', status: 'ACTIVE' },
      { id: 2710263, name: 'Two', status: 'PAUSED' }
    ]);

    expect(await account.campaigns()).toEqual([
      { id: '2710262', name: 'One' },
      { id: '2710263', name: 'Two' }
    ]);

    const { url, init } = request();
    expect(url.origin + url.pathname).toBe(
      'https://server.smartlead.ai/api/v1/campaigns/'
    );
    expect(url.searchParams.get('api_key')).toBe('key');
    expect(new Headers(init?.headers).has('authorization')).toBe(false);
  });

  it('reads campaigns wrapped in an object too', async () => {
    respond({ success: true, campaigns: [{ id: 7, name: 'Seven' }] });

    expect(await account.campaigns()).toEqual([{ id: '7', name: 'Seven' }]);
  });

  it('adds a lead to its campaign, keeping the block, unsubscribe and bounce lists', async () => {
    respond({ ok: true, upload_count: 1, unsubscribed_leads: [] });

    expect(
      await account.add(
        '2710262',
        { email: 'ada@example.com', custom_fields: { fit: '8' } },
        { otherCampaigns: true }
      )
    ).toMatchObject({ upload_count: 1, unsubscribed_leads: 0 });

    const { url, init } = request();
    expect(url.pathname).toBe('/api/v1/campaigns/2710262/leads');
    expect(url.searchParams.get('api_key')).toBe('key');
    expect(init?.method).toBe('POST');
    expect(JSON.parse(init?.body as string)).toEqual({
      lead_list: [{ email: 'ada@example.com', custom_fields: { fit: '8' } }],
      settings: {
        ignore_global_block_list: false,
        ignore_unsubscribe_list: false,
        ignore_community_bounce_list: false,
        ignore_duplicate_leads_in_other_campaign: true
      }
    });
  });
});
