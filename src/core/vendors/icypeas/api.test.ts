import { afterEach, describe, expect, it, vi } from 'vitest';

import type Integration from '@/shared/entities/integration';

import { IcypeasApi } from './api';
import { id } from '@/shared/testing/id';

const account = new IcypeasApi({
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
  return {
    url: String(url),
    headers: new Headers(init?.headers),
    body: init?.body && JSON.parse(init.body as string)
  };
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Icypeas', () => {
  it('checks its key by reading its newest search, the key sent as is', async () => {
    respond({ success: true, items: [] });

    await account.test();

    const { url, headers, body } = request();
    expect(url).toBe('https://app.icypeas.com/api/bulk-single-searchs/read');
    expect(headers.get('authorization')).toBe('key');
    expect(body).toEqual({ mode: 'single', limit: 1 });
  });

  it('starts a search, returning its ID', async () => {
    respond({ success: true, item: { _id: 's1', status: 'NONE' } });

    expect(
      await account.email.search({
        firstname: 'Ada',
        lastname: 'Lovelace',
        domainOrCompany: 'example.com'
      })
    ).toBe('s1');

    const { url, body } = request();
    expect(url).toBe('https://app.icypeas.com/api/email-search');
    expect(body).toEqual({
      firstname: 'Ada',
      lastname: 'Lovelace',
      domainOrCompany: 'example.com'
    });
  });

  it('reads a search by its ID', async () => {
    respond({
      success: true,
      items: [
        {
          status: 'DEBITED',
          results: { emails: [{ email: 'ada@example.com', certainty: 'sure' }] }
        }
      ]
    });

    expect(await account.read('s1')).toEqual({
      status: 'DEBITED',
      results: { emails: [{ email: 'ada@example.com', certainty: 'sure' }] }
    });
    expect(request().body).toEqual({ id: 's1' });
  });

  it('fails when Icypeas refuses a request, though it responds with a 200', async () => {
    respond({
      success: false,
      validationErrors: [{ field: 'domainOrCompany', message: 'is required' }]
    });

    await expect(
      account.email.search({
        firstname: 'Ada',
        lastname: '',
        domainOrCompany: ''
      })
    ).rejects.toMatchObject({
      code: 'BAD_REQUEST',
      message: 'domainOrCompany: is required'
    });
  });

  it('tries a failed read again, but never a failed search', async () => {
    respond({ message: 'Unavailable' }, 503);
    await expect(account.read('s1')).rejects.toMatchObject({
      statusCode: 503,
      retryAfter: 5
    });

    respond({ message: 'Unavailable' }, 503);
    await expect(
      account.email.search({
        firstname: 'Ada',
        lastname: 'Lovelace',
        domainOrCompany: 'example.com'
      })
    ).rejects.toMatchObject({ statusCode: 503, retryAfter: undefined });
  });
});
