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

import { prospeo } from '.';
import type { Prospeo } from '@/shared/enrichments/prospeo/schema';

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

const handle = (tool: Prospeo['tool'], content: Record<string, unknown>) =>
  prospeo.handle(
    null as never,
    { integration: 'i3', tool, content: [] },
    content
  );

afterEach(() => {
  vi.unstubAllGlobals();
});

const request = () => {
  const [url, init] = vi.mocked(fetch).mock.calls[0];
  return { url: String(url), body: JSON.parse(init?.body as string) };
};

const person = {
  email: { status: 'VERIFIED', revealed: true, email: 'ada@acme.com' },
  mobile: { status: 'VERIFIED', revealed: true, mobile: '+12015550123' }
};

describe('Prospeo', () => {
  it('finds an email, asking only for a verified one', async () => {
    respond({ error: false, person });

    expect(
      await handle('email', {
        full_name: 'Ada Lovelace',
        company_website: 'acme.com'
      })
    ).toEqual({ value: { email: 'ada@acme.com' } });
    expect(request()).toEqual({
      url: 'https://api.prospeo.io/enrich-person',
      body: {
        data: { full_name: 'Ada Lovelace', company_website: 'acme.com' },
        only_verified_email: true
      }
    });
  });

  it('finds a mobile number and its email, asking only for a person with a number', async () => {
    respond({ error: false, person });

    expect(await handle('mobile', { linkedin_url: 'ada' })).toEqual({
      value: { phone: '+12015550123', email: 'ada@acme.com' }
    });
    expect(request().body).toEqual({
      data: { linkedin_url: 'ada' },
      only_verified_mobile: true
    });
  });

  it("holds a company's details, its technologies as one text", async () => {
    respond({
      error: false,
      company: {
        company_id: 'c1',
        name: 'Acme',
        employee_count: 40,
        keywords: [],
        funding: null,
        technology: { count: 2, technology_names: ['HubSpot', 'Segment'] }
      }
    });

    expect(await handle('company', { company_website: 'acme.com' })).toEqual({
      value: {
        name: 'Acme',
        employee_count: 40,
        keywords: '',
        funding: null,
        'technology.technology_names': 'HubSpot, Segment'
      }
    });
    expect(request()).toEqual({
      url: 'https://api.prospeo.io/enrich-company',
      body: { data: { company_website: 'acme.com' } }
    });
  });

  it('holds nothing when it finds no match, and fails on any other error', async () => {
    respond({ error: true, error_code: 'NO_MATCH' }, 400);

    expect(await handle('email', { linkedin_url: 'ada' })).toEqual({
      value: null
    });

    respond({ error: true, error_code: 'INSUFFICIENT_CREDITS' }, 400);

    await expect(handle('email', { linkedin_url: 'ada' })).rejects.toThrow(
      'INSUFFICIENT_CREDITS'
    );
  });
});
