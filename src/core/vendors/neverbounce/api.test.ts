import { afterEach, describe, expect, it, vi } from 'vitest';

import type Integration from '@/shared/entities/integration';

import { NeverBounceApi } from './api';
import { id } from '@/shared/testing/id';

const account = new NeverBounceApi({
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

describe('NeverBounce', () => {
  it('checks its key, sent in the query', async () => {
    respond({ status: 'success', credits_info: {} });

    await account.test();

    const { url, headers } = request();
    expect(url.toString()).toBe(
      'https://api.neverbounce.com/v4.2/account/info?key=key'
    );
    expect(headers.get('authorization')).toBeNull();
  });

  it('checks an email', async () => {
    respond({
      status: 'success',
      result: 'catchall',
      flags: ['has_dns'],
      execution_time: 300
    });

    expect(await account.check('ada@example.com')).toEqual({
      result: 'catchall'
    });
    expect(Object.fromEntries(request().url.searchParams)).toEqual({
      key: 'key',
      email: 'ada@example.com'
    });
  });

  it('fails as HTTP would with what its status names, trying again only where its docs say to', async () => {
    respond({ status: 'auth_failure', message: 'Invalid API key' });
    await expect(account.check('ada@example.com')).rejects.toMatchObject({
      statusCode: 401,
      message: 'Invalid API key',
      retryAfter: undefined
    });

    respond({ status: 'throttle_triggered', message: 'Too many requests' });
    await expect(account.check('ada@example.com')).rejects.toMatchObject({
      statusCode: 429,
      retryAfter: 5
    });

    respond({ status: 'general_failure', message: 'Missing parameter' });
    await expect(account.check('ada@example.com')).rejects.toMatchObject({
      statusCode: 502,
      message: 'Missing parameter',
      retryAfter: undefined
    });
  });
});
