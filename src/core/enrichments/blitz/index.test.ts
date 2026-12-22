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

import { blitz } from '.';
import type { Blitz } from '@/shared/enrichments/blitz/schema';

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

const handle = (tool: Blitz['tool'], content: Record<string, unknown>) =>
  blitz.handle(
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

describe('Blitz', () => {
  it('finds an email by LinkedIn profile', async () => {
    respond({ found: true, email: 'ada@acme.com' });

    expect(await handle('profile', { person_linkedin_url: 'ada' })).toEqual({
      value: { email: 'ada@acme.com' }
    });
    expect(request()).toEqual({
      url: 'https://api.blitz-api.ai/v2/enrichment/email',
      body: { person_linkedin_url: 'ada' }
    });
  });

  it('finds the person behind a work email', async () => {
    respond({
      found: true,
      person: {
        full_name: 'Ada Lovelace',
        connections_count: 500,
        experiences: [{ job_title: 'CTO', company_name: 'Acme' }]
      }
    });

    expect(await handle('person', { email: 'ada@acme.com' })).toEqual({
      value: {
        full_name: 'Ada Lovelace',
        'experiences.0.job_title': 'CTO',
        'experiences.0.company_name': 'Acme'
      }
    });
    expect(request()).toEqual({
      url: 'https://api.blitz-api.ai/v2/enrichment/email-to-person',
      body: { email: 'ada@acme.com' }
    });
  });

  it("finds a company's LinkedIn page", async () => {
    const page = {
      company_name: 'Acme',
      company_linkedin_url: 'https://www.linkedin.com/company/acme'
    };

    respond({ found: true, ...page });

    expect(await handle('company', { domain: 'acme.com' })).toEqual({
      value: page
    });
    expect(request()).toEqual({
      url: 'https://api.blitz-api.ai/v2/enrichment/domain-to-linkedin',
      body: { domain: 'acme.com' }
    });
  });

  it.each([
    ['employee_growth', 'company-employee-growth'],
    ['job_posting_growth', 'company-job-posting-growth']
  ] as const)('counts %s under each month', async (tool, path) => {
    respond({
      found: true,
      months: [
        { month: '2026-09', count: 38 },
        { month: '2026-10', count: 40 }
      ]
    });

    expect(await handle(tool, { company_linkedin_url: 'acme' })).toEqual({
      value: { '2026-09': 38, '2026-10': 40 }
    });
    expect(request()).toEqual({
      url: `https://api.blitz-api.ai/v2/signal/${path}`,
      body: { company_linkedin_url: 'acme' }
    });
  });

  it.each([
    ['profile', { person_linkedin_url: 'ada' }, { email: null }],
    ['person', { email: 'ada@acme.com' }, { person: null }],
    ['company', { domain: 'acme.com' }, { company_linkedin_url: null }],
    ['employee_growth', { company_linkedin_url: 'acme' }, { months: [] }]
  ] as const)(
    'holds nothing when %s finds none',
    async (tool, content, body) => {
      respond({ found: false, ...body });

      expect(await handle(tool, content)).toEqual({ value: null });
    }
  );
});
