import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { request } from '@/core/request';
import { fetchCall } from '@/core/testing/fetch';

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockResolvedValue(
    new Response('{"ok":true}', {
      headers: { 'Content-Type': 'application/json' }
    })
  );
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

describe('request', () => {
  it('adds params to the query, keeping falsy values but not empty ones', async () => {
    await request({
      url: 'https://api.test/items?keep=1',
      params: { page: 0, all: false, q: '', skip: undefined, none: null }
    });

    expect(Object.fromEntries(fetchCall().url.searchParams)).toEqual({
      keep: '1',
      page: '0',
      all: 'false'
    });
  });

  it('sends json encoded, labelled as such', async () => {
    await request({
      url: 'https://api.test',
      method: 'POST',
      json: [{ a: 1 }]
    });

    const { init, headers } = fetchCall();

    expect(init?.body).toBe('[{"a":1}]');
    expect(headers.get('content-type')).toBe('application/json');
  });
});

describe('request failing', () => {
  const fail = (body: string, status = 400, headers?: Record<string, string>) =>
    fetchMock.mockResolvedValue(new Response(body, { status, headers }));
  const json = { 'Content-Type': 'application/json' };
  const fetchError = () =>
    request({ url: 'https://api.test/x' }).catch((error) => error);

  it.each([
    [
      'message over error name',
      '{"statusCode":401,"error":"Unauthorized","message":"Invalid API key"}',
      401,
      json,
      'Invalid API key'
    ],
    [
      'nested Google error message',
      '{"error":{"code":403,"message":"No access"}}',
      403,
      json,
      'No access'
    ],
    [
      'OAuth error_description',
      '{"error":"invalid_grant","error_description":"Token expired"}',
      400,
      json,
      'Token expired'
    ],
    [
      'errorMessage field',
      '{"errorMessage":"Campaign not found"}',
      404,
      json,
      'Campaign not found'
    ],
    [
      'RFC 7807 problem detail',
      '{"title":"Unauthorized","status":401,"detail":"Invalid API key"}',
      401,
      { 'Content-Type': 'application/problem+json' },
      'Invalid API key'
    ],
    [
      'nested detail message',
      '{"detail":{"error":"insufficient_balance","message":"Add funds"}}',
      402,
      json,
      'Add funds'
    ],
    [
      'msg field',
      '{"msg":"Key is missing or invalid"}',
      401,
      json,
      'Key is missing or invalid'
    ],
    [
      'nested error string',
      '{"status":401,"error":{"error":"Invalid API key"}}',
      401,
      json,
      'Invalid API key'
    ],
    [
      'error_code fallback',
      '{"error":true,"error_code":"INVALID_API_KEY"}',
      400,
      json,
      'INVALID_API_KEY'
    ],
    [
      'errors array message over detail',
      '{"detail":"See the errors array","errors":[{"message":"Email is blank"}]}',
      400,
      json,
      'Email is blank'
    ],
    ['plain text body', 'Nope', 500, undefined, 'Nope'],
    ['empty body fallback', '', 502, undefined, 'Request failed with 502'],
    [
      'unreadable JSON fallback',
      '{"detail":["x"]}',
      422,
      json,
      'Request failed with 422'
    ]
  ])('extracts message from %s', async (_, body, status, headers, message) => {
    fail(body, status, headers);
    expect((await fetchError()).message).toBe(message);
  });

  it('still says when to retry a rate limit', async () => {
    fail('', 429, { 'retry-after': '3' });
    expect(await fetchError()).toMatchObject({
      statusCode: 429,
      retryAfter: 5
    });
  });

  it('says to retry a server error or a timeout on a request safe to repeat, and not one it refused', async () => {
    fail('', 503);
    expect(await fetchError()).toMatchObject({
      statusCode: 503,
      retryAfter: 5
    });

    fail('', 408);
    expect(await fetchError()).toMatchObject({
      statusCode: 408,
      retryAfter: 5
    });

    fail('', 422);
    expect((await fetchError()).retryAfter).toBeUndefined();
  });

  it('leaves a post that failed on the server to its caller, unless it is safe to repeat', async () => {
    const post = (idempotent?: boolean) => {
      fail('', 503);

      return request({
        url: 'https://api.test/x',
        method: 'POST',
        idempotent
      }).catch((error) => error);
    };

    expect((await post()).retryAfter).toBeUndefined();
    expect(await post(true)).toMatchObject({ statusCode: 503, retryAfter: 5 });
  });

  it('says to retry a request that timed out or never connected', async () => {
    fetchMock.mockRejectedValueOnce(
      Object.assign(new Error('timed out'), { name: 'TimeoutError' })
    );
    expect(await fetchError()).toMatchObject({
      statusCode: 504,
      retryAfter: 5
    });

    fetchMock.mockRejectedValueOnce(new TypeError('fetch failed'));
    expect(await fetchError()).toMatchObject({
      statusCode: 502,
      retryAfter: 5
    });
  });

  it('gives up on a request after its timeout', async () => {
    fetchMock.mockResolvedValue(new Response('{}'));

    await request({ url: 'https://api.test/x', timeout: 30_000 });

    expect(fetchMock.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal);
  });
});
