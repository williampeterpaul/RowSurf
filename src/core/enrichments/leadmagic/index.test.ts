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

import { leadmagic } from '.';
import type { LeadMagic } from '@/shared/enrichments/leadmagic/schema';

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

const handle = (tool: LeadMagic['tool'], content: Record<string, unknown>) =>
  leadmagic.handle(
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

describe('LeadMagic', () => {
  it('finds an email with the inputs the row fills', async () => {
    respond({ email: 'ada@acme.com', status: 'valid' });

    expect(
      await handle('name', {
        full_name: 'Ada Lovelace',
        domain: '',
        company_name: 'Acme'
      })
    ).toEqual({ value: { email: 'ada@acme.com' } });
    expect(request()).toEqual({
      url: 'https://api.leadmagic.io/v1/people/email-finder',
      body: { full_name: 'Ada Lovelace', company_name: 'Acme' }
    });
  });

  it('finds a mobile number', async () => {
    respond({ mobile_number: '12015550123' });

    expect(await handle('mobile', { work_email: 'ada@acme.com' })).toEqual({
      value: { phone: '12015550123' }
    });
    expect(request()).toEqual({
      url: 'https://api.leadmagic.io/v1/people/mobile-finder',
      body: { work_email: 'ada@acme.com' }
    });
  });

  it('checks for a job change', async () => {
    respond({
      status: 'JOB_CHANGE_DETECTED',
      current_company: 'Babbage',
      current_position: { title: 'CTO', start_date: 'Sep 2026' },
      credits_consumed: 3
    });

    expect(
      await handle('job_change', { profile_url: 'ada', company_name: 'Acme' })
    ).toEqual({
      value: {
        status: 'JOB_CHANGE_DETECTED',
        current_company: 'Babbage',
        'current_position.title': 'CTO',
        'current_position.start_date': 'Sep 2026'
      }
    });
    expect(request()).toEqual({
      url: 'https://api.leadmagic.io/v1/people/job-change-detector',
      body: { profile_url: 'ada', company_name: 'Acme' }
    });
  });

  it('finds who holds a role', async () => {
    respond({ name: 'Ada Lovelace', profile_url: 'linkedin.com/in/ada' });

    expect(
      await handle('role', { job_title: 'CTO', company_domain: 'acme.com' })
    ).toEqual({
      value: { name: 'Ada Lovelace', profile_url: 'linkedin.com/in/ada' }
    });
    expect(request()).toEqual({
      url: 'https://api.leadmagic.io/v1/people/role-finder',
      body: { job_title: 'CTO', company_domain: 'acme.com' }
    });
  });

  it("lists a company's technologies as one text", async () => {
    respond({ data: [{ name: 'HubSpot' }, { name: 'Segment' }] });

    expect(
      await handle('technologies', { company_domain: 'acme.com' })
    ).toEqual({ value: { technologies: 'HubSpot, Segment' } });
    expect(request()).toEqual({
      url: 'https://api.leadmagic.io/v1/companies/technographics',
      body: { company_domain: 'acme.com' }
    });
  });

  it.each([
    ['profile', { profile_url: 'ada' }, { email: null, status: null }],
    ['mobile', { profile_url: 'ada' }, { message: 'Not found' }],
    ['job_change', { profile_url: 'ada' }, { status: 'PROFILE_NOT_FOUND' }],
    ['role', { job_title: 'CTO' }, { message: 'Role not found.' }],
    ['technologies', { company_domain: 'acme.com' }, { message: 'None' }]
  ] as const)(
    'holds nothing when %s finds none',
    async (tool, content, body) => {
      respond(body);

      expect(await handle(tool, content)).toEqual({ value: null });
    }
  );
});
