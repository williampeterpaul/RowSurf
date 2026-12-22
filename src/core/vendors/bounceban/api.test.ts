import { afterEach, describe, expect, it, vi } from 'vitest';

import type Integration from '@/shared/entities/integration';

import { BounceBanApi } from './api';
import { id } from '@/shared/testing/id';

const account = new BounceBanApi({
  id: id(3),
  token: 'key',
  limits: { concurrent: 10 }
} as Integration);

const respond = (body: unknown) =>
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async () =>
        new Response(JSON.stringify(body), {
          status: 200,
          headers: { 'content-type': 'application/json' }
        })
    )
  );

const request = () => {
  const [url, init] = vi.mocked(fetch).mock.calls[0];
  return { url: new URL(String(url)), headers: new Headers(init?.headers) };
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('BounceBan', () => {
  it('checks its key, sent as is', async () => {
    respond({ owner_email: 'ada@example.com', available_credits: 375215 });

    await account.test();

    const { url, headers } = request();
    expect(url.toString()).toBe('https://api.bounceban.com/v1/account');
    expect(headers.get('authorization')).toBe('key');
  });
});
