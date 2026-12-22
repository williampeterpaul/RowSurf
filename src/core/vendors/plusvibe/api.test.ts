import { afterEach, describe, expect, it, vi } from 'vitest';

import type Integration from '@/shared/entities/integration';

import { PlusVibeApi } from './api';
import { id } from '@/shared/testing/id';

const account = new PlusVibeApi({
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

describe('PlusVibe', () => {
  it('checks its key in a header by listing its workspaces', async () => {
    respond({ status: 'success', workspaces: [{ _id: 'w1', name: 'Main' }] });

    await account.test();

    const { url, headers } = request();
    expect(url.toString()).toBe('https://api.plusvibe.ai/api/v1/authenticate');
    expect(headers.get('x-api-key')).toBe('key');
    expect(headers.has('authorization')).toBe(false);
  });

  it('lists each workspace with its campaigns, side by side and page by page', async () => {
    const pages: Record<string, unknown> = {
      '': {
        status: 'success',
        workspaces: [
          { _id: 'w1', name: 'Main' },
          { _id: 'w2', name: 'Client' }
        ]
      },
      'w1:': {
        data: [{ id: 'c1', camp_name: 'One' }],
        has_more: true,
        next_starting_after: 'c1'
      },
      'w1:c1': { data: [{ id: 'c2', camp_name: 'Two' }], has_more: false },
      'w2:': { data: [{ id: 'c3', camp_name: 'Three' }], has_more: false }
    };

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        const params = new URL(url).searchParams;
        const key = params.has('workspace_id')
          ? `${params.get('workspace_id')}:${
              params.get('starting_after') ?? ''
            }`
          : '';

        return new Response(JSON.stringify(pages[key]), {
          status: 200,
          headers: { 'content-type': 'application/json' }
        });
      })
    );

    expect(await account.campaigns()).toEqual([
      {
        id: 'w1',
        name: 'Main',
        campaigns: [
          { id: 'c1', name: 'One' },
          { id: 'c2', name: 'Two' }
        ]
      },
      { id: 'w2', name: 'Client', campaigns: [{ id: 'c3', name: 'Three' }] }
    ]);

    expect(
      vi
        .mocked(fetch)
        .mock.calls.map(([url]) =>
          Object.fromEntries(new URL(String(url)).searchParams)
        )
    ).toContainEqual({
      workspace_id: 'w1',
      campaign_type: 'parent',
      limit: '100'
    });
    expect(fetch).toHaveBeenCalledTimes(4);
  });

  it('adds a lead to its campaign, resuming it once completed', async () => {
    respond({ status: 'success', leads_uploaded: 1 });

    expect(
      await account.add(
        { id: 'c1', workspace: 'w1' },
        { email: 'ada@example.com', custom_variables: { fit: '8' } },
        { skipCampaign: true }
      )
    ).toMatchObject({ leads_uploaded: 1, already_in_campaign: 0 });

    const { url, init, body } = request();
    expect(url.pathname).toBe('/api/v1/lead/add');
    expect(init?.method).toBe('POST');
    expect(body).toEqual({
      workspace_id: 'w1',
      campaign_id: 'c1',
      leads: [{ email: 'ada@example.com', custom_variables: { fit: '8' } }],
      skip_if_in_workspace: false,
      skip_lead_in_active_pause_camp: true,
      skip_lead_for_active_only_camp: false,
      resume_camp_if_completed: true,
      hubspot_sync: false,
      is_overwrite: false,
      verify_lead: false
    });
  });
});
