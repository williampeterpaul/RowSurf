import { afterEach, describe, expect, it, vi } from 'vitest';

import type Integration from '@/shared/entities/integration';

import { LemlistApi } from './api';
import { id } from '@/shared/testing/id';

const account = new LemlistApi({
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

describe('Lemlist', () => {
  it('checks its key by basic auth, the key as the password', async () => {
    respond({ _id: 'tea_1' });

    await account.test();

    const { url, headers } = request();
    expect(url.toString()).toBe('https://api.lemlist.com/api/team');
    expect(headers.get('authorization')).toBe(
      `Basic ${Buffer.from(':key').toString('base64')}`
    );
  });

  it('lists campaigns page by page until a page is short', async () => {
    respond(
      Array.from({ length: 100 }, (_, i) => ({
        _id: `cam_${i}`,
        name: `C${i}`,
        status: 'running'
      })),
      { campaigns: [{ _id: 'cam_last', name: 'Last' }] }
    );

    const campaigns = await account.campaigns();

    expect(campaigns).toHaveLength(101);
    expect(campaigns[0]).toEqual({ id: 'cam_0', name: 'C0' });
    expect(campaigns[100]).toEqual({ id: 'cam_last', name: 'Last' });
    expect(Object.fromEntries(request(0).url.searchParams)).toEqual({
      version: 'v2',
      limit: '100',
      offset: '0'
    });
    expect(request(1).url.searchParams.get('offset')).toBe('100');
  });

  it('adds a lead to its campaign, its custom variables alongside', async () => {
    respond({ _id: 'lea_1' });

    await account.add(
      'cam_1',
      { email: 'ada@example.com', fit: '8' },
      { deduplicate: true }
    );

    const { url, init, body } = request();
    expect(url.pathname).toBe('/api/campaigns/cam_1/leads/');
    expect(url.searchParams.get('deduplicate')).toBe('true');
    expect(init?.method).toBe('POST');
    expect(body).toEqual({ email: 'ada@example.com', fit: '8' });
  });
});
