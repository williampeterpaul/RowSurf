import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/core/request/public', () => ({ request: vi.fn() }));
vi.mock('@/core/keys', () => ({ keys: { integration: vi.fn() } }));

import type Integration from '@/shared/entities/integration';
import { keys } from '@/core/keys';
import { request } from '@/core/request/public';
import { http } from '.';
import type { Http } from '@/shared/actions/http/schema';

const requestMock = vi.mocked(request);

const connect = (headers: Integration['headers'] = []) =>
  vi.mocked(keys.integration).mockReturnValue({
    id: 'c1',
    endpoint: 'https://api.example.com/v1/',
    headers,
    limits: { concurrent: 5 }
  } as Integration);

const action = (settings: Partial<Http> = {}): Http => ({
  integration: 'c1',
  method: 'POST',
  path: '/people',
  format: 'form',
  content: [],
  body: '',
  ...settings
});

const call = () => requestMock.mock.calls[0][0];

beforeEach(() => {
  requestMock.mockReset().mockResolvedValue(null);
  connect();
});

describe('Http', () => {
  it("sends the content as a JSON body with its method to the path under the connection's base URL, with its headers", async () => {
    connect([
      { key: 'Authorization', value: 'Bearer key' },
      { key: 'X-Team', value: 'growth' }
    ]);

    await http.handle(null as never, action({ method: 'PUT' }), {
      name: 'ada',
      tags: ['a']
    });

    expect(call()).toMatchObject({
      method: 'PUT',
      url: 'https://api.example.com/v1/people',
      body: '{"name":"ada","tags":["a"]}'
    });
    expect(Object.fromEntries(call().headers)).toEqual({
      authorization: 'Bearer key',
      'x-team': 'growth',
      'content-type': 'application/json'
    });
  });

  it('keeps a content type the headers set', async () => {
    connect([{ key: 'Content-Type', value: 'application/vnd.api+json' }]);

    await http.handle(null as never, action(), { name: 'ada' });

    expect(call().headers.get('content-type')).toBe('application/vnd.api+json');
  });

  it('sends whatever its content holds as the JSON body, an empty object or list included', async () => {
    for (const content of [[{ id: 1 }, { id: 2 }], {}, [], null]) {
      requestMock.mockClear();

      await http.handle(
        null as never,
        action({ format: 'json' }),
        content as never
      );

      expect(call()).toMatchObject({
        method: 'POST',
        body: JSON.stringify(content)
      });
      expect(call().headers.get('content-type')).toBe('application/json');
    }
  });

  it('nests a key with dots from a form, such as custom.webhookUrl, but sends JSON as written', async () => {
    await http.handle(null as never, action(), {
      email: 'ada@example.com',
      'custom.webhookUrl': 'https://example.com/hook'
    });

    expect(call().body).toBe(
      JSON.stringify({
        email: 'ada@example.com',
        custom: { webhookUrl: 'https://example.com/hook' }
      })
    );

    requestMock.mockClear();

    await http.handle(null as never, action({ format: 'json' }), {
      'a.b': 1
    });

    expect(call().body).toBe(JSON.stringify({ 'a.b': 1 }));
  });

  it('sends the content as a query for GET and DELETE, leaving out what is empty', async () => {
    for (const method of ['GET', 'DELETE'] as const) {
      requestMock.mockClear();

      await http.handle(null as never, action({ method }), {
        email: 'ada@example.com',
        tags: ['a', 'b'],
        title: null,
        city: ''
      });

      const url = new URL(call().url);

      expect(call()).toMatchObject({ method, body: null });
      expect(call().headers.has('content-type')).toBe(false);
      expect(Object.fromEntries(url.searchParams)).toEqual({
        email: 'ada@example.com',
        tags: '["a","b"]'
      });
    }
  });

  it('keeps each value of a JSON response under its key, nested keys and list positions joined by dots', async () => {
    requestMock.mockResolvedValueOnce(
      JSON.stringify({
        total: 12,
        data: { company: 'Acme', tags: ['a', 'b'], live: true },
        lead: null
      })
    );

    expect(await http.handle(null as never, action(), { name: 'ada' })).toEqual(
      {
        value: {
          total: 12,
          'data.company': 'Acme',
          'data.tags.0': 'a',
          'data.tags.1': 'b',
          'data.live': true,
          lead: null
        }
      }
    );
  });

  it('keeps anything but a JSON object under result, and nothing as nothing', async () => {
    for (const [text, value] of [
      [' plain text\n', { result: 'plain text' }],
      ['"quoted"', { result: 'quoted' }],
      ['[1,2]', { 'result.0': 1, 'result.1': 2 }],
      ['7', { result: 7 }],
      [' \n', null],
      [null, null]
    ] as const) {
      requestMock.mockResolvedValueOnce(text);

      expect(
        await http.handle(null as never, action(), { name: 'ada' })
      ).toEqual({ value });
    }
  });

  it('keeps the first 100 values, text cut at 2000 characters, and fails a response past 64 KB', async () => {
    requestMock.mockResolvedValueOnce(
      JSON.stringify({
        note: 'x'.repeat(3000),
        items: Array.from({ length: 150 }, (_, i) => i)
      })
    );

    expect(await http.handle(null as never, action(), { name: 'ada' })).toEqual(
      {
        value: Object.fromEntries([
          ['note', 'x'.repeat(2000)],
          ...Array.from({ length: 99 }, (_, i) => [`items.${i}`, i])
        ])
      }
    );

    requestMock.mockResolvedValueOnce('x'.repeat(64 * 1024));

    await expect(
      http.handle(null as never, action(), { name: 'ada' })
    ).rejects.toThrow('The endpoint responded with more than 64 KB');
  });
});
