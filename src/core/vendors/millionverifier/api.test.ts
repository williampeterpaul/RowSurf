import { afterEach, describe, expect, it, vi } from 'vitest';

import type Integration from '@/shared/entities/integration';

import { MillionVerifierApi } from './api';
import { id } from '@/shared/testing/id';

const account = new MillionVerifierApi({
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

describe('MillionVerifier', () => {
  it('checks its key, sent in the query', async () => {
    respond({ credits: 12345, bulk_credits: 12345, renewing_credits: 0 });

    await account.test();

    const { url, headers } = request();
    expect(url.toString()).toBe(
      'https://api.millionverifier.com/api/v3/credits?api=key'
    );
    expect(headers.get('authorization')).toBeNull();
  });

  it('checks an email', async () => {
    respond({
      email: 'ada@example.com',
      quality: 'good',
      result: 'ok',
      resultcode: 1,
      subresult: 'ok',
      credits: 3454,
      error: '',
      livemode: true
    });

    expect(await account.check('ada@example.com')).toEqual({ result: 'ok' });

    const { url } = request();
    expect(url.pathname).toBe('/api/v3/');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      api: 'key',
      email: 'ada@example.com'
    });
  });

  it('fails with the error MillionVerifier reports in a 200', async () => {
    respond({ result: 'error', error: 'apikey_not_found' });

    await expect(account.test()).rejects.toMatchObject({
      code: 'BAD_REQUEST',
      message: 'apikey_not_found'
    });
  });
});
