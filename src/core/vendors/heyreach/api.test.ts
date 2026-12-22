import { afterEach, describe, expect, it, vi } from 'vitest';

import type Integration from '@/shared/entities/integration';

import { HeyReachApi } from './api';
import { id } from '@/shared/testing/id';

const account = new HeyReachApi({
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

describe('HeyReach', () => {
  it('checks its key in a header rather than as a bearer token', async () => {
    respond(null);

    await account.test();

    const { url, headers } = request();
    expect(url.toString()).toBe(
      'https://api.heyreach.io/api/public/auth/CheckApiKey'
    );
    expect(headers.get('x-api-key')).toBe('key');
    expect(headers.has('authorization')).toBe(false);
  });

  it('lists campaigns page by page until it has them all, ids as text', async () => {
    respond(
      {
        totalCount: 101,
        items: Array.from({ length: 100 }, (_, i) => ({
          id: i + 1,
          name: `C${i + 1}`,
          status: 'IN_PROGRESS'
        }))
      },
      { totalCount: 101, items: [{ id: 274079, name: 'Last' }] }
    );

    const campaigns = await account.campaigns();

    expect(campaigns).toHaveLength(101);
    expect(campaigns[0]).toEqual({ id: '1', name: 'C1' });
    expect(campaigns[100]).toEqual({ id: '274079', name: 'Last' });
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(request(0).url.pathname).toBe('/api/public/campaign/GetAll');
    expect(request(0).init?.method).toBe('POST');
    expect(request(0).body).toEqual({ offset: 0, limit: 100 });
    expect(request(1).body).toEqual({ offset: 100, limit: 100 });
  });

  it('adds a lead to its campaign, resuming it when finished but never when paused', async () => {
    respond({ addedLeadsCount: 1, updatedLeadsCount: 0 });

    expect(
      await account.add('274079', {
        profileUrl: 'https://www.linkedin.com/in/ada',
        customUserFields: [{ name: 'fit', value: '8' }]
      })
    ).toEqual({ addedLeadsCount: 1, updatedLeadsCount: 0 });

    const { url, init, body } = request();
    expect(url.pathname).toBe('/api/public/campaign/AddLeadsToCampaignV2');
    expect(init?.method).toBe('POST');
    expect(body).toEqual({
      campaignId: 274079,
      accountLeadPairs: [
        {
          lead: {
            profileUrl: 'https://www.linkedin.com/in/ada',
            customUserFields: [{ name: 'fit', value: '8' }]
          }
        }
      ],
      resumeFinishedCampaign: true,
      resumePausedCampaign: false
    });
  });
});
