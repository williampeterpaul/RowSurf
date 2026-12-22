import { afterEach, describe, expect, it, vi } from 'vitest';

import { fetchCall, stubJson } from '@/core/testing/fetch';
import type Integration from '@/shared/entities/integration';
import { id } from '@/shared/testing/id';

import { InstantlyApi } from './api';

const account = new InstantlyApi({
  id: id(3),
  token: 'key',
  limits: { concurrent: 5 }
} as Integration);

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Instantly', () => {
  it('follows the campaigns cursor until there is no next page', async () => {
    stubJson(
      {
        items: [{ id: 'c1', name: 'One', status: 1 }],
        next_starting_after: 'c1'
      },
      { items: [{ id: 'c2', name: 'Two' }] }
    );

    expect(await account.campaigns()).toEqual([
      { id: 'c1', name: 'One' },
      { id: 'c2', name: 'Two' }
    ]);

    const first = fetchCall(0).url;
    const second = fetchCall(1).url;
    expect(first.pathname).toBe('/api/v2/campaigns');
    expect(first.searchParams.get('limit')).toBe('100');
    expect(first.searchParams.has('starting_after')).toBe(false);
    expect(second.searchParams.get('starting_after')).toBe('c1');
  });

  it('stops after a few pages, however many more there are', async () => {
    stubJson(
      ...Array.from({ length: 10 }, (_, i) => ({
        items: [{ id: `c${i}`, name: `${i}` }],
        next_starting_after: `c${i}`
      }))
    );

    expect(await account.campaigns()).toHaveLength(5);
    expect(fetch).toHaveBeenCalledTimes(5);
  });

  it('adds a lead with its token, to its campaign, as the bulk endpoint takes it', async () => {
    stubJson({ leads_uploaded: 1, created_leads: [{ id: 'lead-1' }] });

    expect(
      await account.add(
        'camp-1',
        { email: 'ada@example.com', custom_variables: { fit: '8' } },
        { skipCampaign: true }
      )
    ).toMatchObject({ leads_uploaded: 1 });

    const { url, init, headers, body } = fetchCall();
    expect(url.toString()).toBe('https://api.instantly.ai/api/v2/leads/add');
    expect(init?.method).toBe('POST');
    expect(headers.get('authorization')).toBe('Bearer key');
    expect(body).toEqual({
      campaign_id: 'camp-1',
      leads: [{ email: 'ada@example.com', custom_variables: { fit: '8' } }],
      skip_if_in_workspace: false,
      skip_if_in_campaign: true
    });
  });

  it('tests a key with one page of one campaign', async () => {
    stubJson({ items: [] });

    await expect(account.test()).resolves.toBeUndefined();

    const { url } = fetchCall();
    expect(url.pathname).toBe('/api/v2/campaigns');
    expect(url.searchParams.get('limit')).toBe('1');
  });
});
