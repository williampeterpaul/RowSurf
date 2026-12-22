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

import { serper } from '.';
import type { Serper } from '@/shared/enrichments/serper/schema';

const respond = (body: unknown) =>
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async () =>
        new Response(JSON.stringify(body), {
          headers: { 'content-type': 'application/json' }
        })
    )
  );

const handle = (tool: Serper['tool'], content: Record<string, unknown>) =>
  serper.handle(
    null as never,
    { integration: 'i3', tool, content: [] },
    content
  );

const request = () => {
  const [url, init] = vi.mocked(fetch).mock.calls[0];
  return {
    url: String(url),
    body: init?.body && JSON.parse(init.body as string)
  };
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Serper', () => {
  it('searches Google', async () => {
    respond({
      searchParameters: { q: 'Acme' },
      organic: [{ title: 'Acme', link: 'https://acme.com', position: 1 }],
      knowledgeGraph: { title: 'Acme', attributes: { Founded: '1899' } },
      credits: 1
    });

    expect(await handle('search', { q: 'Acme', gl: 'de' })).toEqual({
      value: {
        'knowledgeGraph.title': 'Acme',
        'knowledgeGraph.attributes.Founded': '1899',
        'organic.0.title': 'Acme',
        'organic.0.link': 'https://acme.com'
      }
    });
    expect(request()).toEqual({
      url: 'https://google.serper.dev/search',
      body: { q: 'Acme', gl: 'de' }
    });
  });

  it('searches the news', async () => {
    respond({ news: [{ title: 'Acme raises', link: 'https://news.com' }] });

    expect(await handle('news', { q: 'Acme', gl: '' })).toEqual({
      value: {
        'news.0.title': 'Acme raises',
        'news.0.link': 'https://news.com'
      }
    });
    expect(request()).toEqual({
      url: 'https://google.serper.dev/news',
      body: { q: 'Acme' }
    });
  });

  it('finds the place that matches best', async () => {
    respond({
      places: [
        { title: 'Acme', phoneNumber: '030 1234', cid: '1' },
        { title: 'Acme Two' }
      ]
    });

    expect(await handle('places', { q: 'Acme Berlin' })).toEqual({
      value: { title: 'Acme', phoneNumber: '030 1234' }
    });
    expect(request().url).toBe('https://google.serper.dev/places');
  });

  it.each(['search', 'news', 'places'] as const)(
    'holds nothing when %s finds none',
    async (tool) => {
      respond({ credits: 1 });

      expect(await handle(tool, { q: 'Acme' })).toEqual({ value: null });
    }
  );
});
