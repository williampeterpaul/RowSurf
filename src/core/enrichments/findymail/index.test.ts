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

import { findymail } from '.';
import type { Findymail } from '@/shared/enrichments/findymail/schema';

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

const handle = (tool: Findymail['tool'], content: Record<string, unknown>) =>
  findymail.handle(
    null as never,
    { integration: 'i3', tool, content: [] },
    content
  );

const request = () => {
  const [url, init] = vi.mocked(fetch).mock.calls[0];
  return { url: String(url), body: JSON.parse(init?.body as string) };
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Findymail', () => {
  it('finds an email by name', async () => {
    respond({ contact: { email: 'ada@example.com' } });

    expect(await handle('name', { name: 'Ada', domain: 'acme.com' })).toEqual({
      value: { email: 'ada@example.com' }
    });
    expect(request()).toEqual({
      url: 'https://app.findymail.com/api/search/name',
      body: { name: 'Ada', domain: 'acme.com' }
    });
  });

  it('finds an email by LinkedIn profile', async () => {
    respond({ contact: { email: 'ada@example.com' } });

    await handle('profile', { linkedin_url: 'linkedin.com/in/ada' });
    expect(request()).toEqual({
      url: 'https://app.findymail.com/api/search/business-profile',
      body: { linkedin_url: 'linkedin.com/in/ada' }
    });
  });

  it('holds nothing when it finds no email', async () => {
    respond({ contact: null });

    expect(await handle('profile', { linkedin_url: 'ada' })).toEqual({
      value: null
    });
  });
});
