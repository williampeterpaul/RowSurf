import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/core/keys', () => ({
  keys: {
    integration: vi.fn(() => ({
      id: 3,
      token: 'key',
      limits: { concurrent: 5 }
    }))
  }
}));

import { treg } from '.';

const tool = {
  id: 'acme.people.search',
  kind: 'data',
  name: 'Search people',
  summary: 'Search people by title',
  provider_display: 'Acme',
  method: 'POST',
  input: {},
  test_request: null as { body: unknown } | null
};

const respond = (entry: Partial<typeof tool>, response: unknown = {}) => {
  const fetch = vi.fn();
  for (const body of [{ endpoint: { ...tool, ...entry } }, response])
    fetch.mockResolvedValueOnce(
      new Response(JSON.stringify(body), {
        headers: { 'content-type': 'application/json' }
      })
    );
  vi.stubGlobal('fetch', fetch);
};

const handle = (content: Record<string, unknown>) =>
  treg.handle(
    null as never,
    { integration: 'i3', tool: tool.id, content: [] },
    content
  );

const request = () => {
  const [url, init] = vi.mocked(fetch).mock.calls[1];
  return {
    url: String(url),
    method: init?.method,
    body: init?.body && JSON.parse(init.body as string)
  };
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Treg', () => {
  it('sends each input where the catalog puts it, as the type it takes, and leaves out blanks', async () => {
    respond({
      input: {
        pathParams: { team: { type: 'string', required: true } },
        queryParams: { page: { type: 'integer' } },
        body: {
          zip: { type: 'string' },
          size: { type: 'integer' },
          titles: { type: 'array' },
          tags: { type: ['array', 'null'] },
          'filter.remote': { type: 'boolean' },
          note: { type: 'string' }
        }
      }
    });

    await handle({
      team: 'a/b',
      page: 2,
      zip: 94107,
      size: '50',
      titles: 'CEO, Founder',
      tags: ['a', 'b'],
      'filter.remote': true,
      note: ' '
    });

    expect(request()).toEqual({
      url: 'https://treg.to/call/acme.people.search?team=a%2Fb&page=2',
      method: 'POST',
      body: {
        zip: '94107',
        size: 50,
        titles: ['CEO, Founder'],
        tags: ['a', 'b'],
        filter: { remote: true }
      }
    });
  });

  it('lists the body of a tool whose example does, and sends none to a tool that takes none', async () => {
    respond({
      input: { body: { keyword: { type: 'string' } } },
      test_request: { body: [{ keyword: 'coffee' }] }
    });
    await handle({ keyword: 'tea' });
    expect(request().body).toEqual([{ keyword: 'tea' }]);

    respond({
      method: 'GET',
      input: { queryParams: { keyword: { type: 'string' } } }
    });
    await handle({ keyword: 'tea' });
    expect(request()).toEqual({
      url: 'https://treg.to/call/acme.people.search?keyword=tea',
      method: 'GET',
      body: undefined
    });
  });

  it("holds a routed tool's output alone", async () => {
    respond(
      { kind: 'routed' },
      { output: { email: 'ada@example.com' }, raw: { id: 1 }, _treg: {} }
    );
    expect(await handle({})).toEqual({ value: { email: 'ada@example.com' } });
  });

  it('calls nothing without an input the tool requires', async () => {
    respond({
      input: { body: { properties: { email: { required: true } } } }
    });

    await expect(handle({ email: '' })).rejects.toThrow('The tool needs email');
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
