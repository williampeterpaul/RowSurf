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

import { icypeas } from '.';
import type { Icypeas } from '@/shared/enrichments/icypeas/schema';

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

const handle = (tool: Icypeas['tool'], content: Record<string, unknown>) =>
  icypeas.handle(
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

describe('Icypeas', () => {
  it('finds a phone number, by the profile when an email is given too', async () => {
    respond({ success: true, phones: ['+33600000000', '0600000001'] });

    expect(
      await handle('phone', {
        profileUrl: 'linkedin.com/in/ada',
        email: 'ada@acme.com'
      })
    ).toEqual({ value: { phone: '+33600000000' } });
    expect(request()).toEqual({
      url: 'https://app.icypeas.com/api/sync/phone-search',
      body: { profileUrl: 'linkedin.com/in/ada' }
    });
  });

  it.each([
    [
      'profile_url',
      { firstname: 'Ada', lastname: 'Lovelace', companyOrDomain: 'acme.com' },
      'url-search/profile',
      'profile_url'
    ],
    [
      'reverse_email',
      { email: 'ada@acme.com' },
      'reverse-email-lookup',
      'profile_url'
    ],
    [
      'company_url',
      { companyOrDomain: 'acme.com' },
      'url-search/company',
      'company_url'
    ]
  ] as const)('finds a URL with %s', async (tool, content, path, key) => {
    respond({ success: true, status: 'FOUND', result: 'linkedin.com/ada' });

    expect(await handle(tool, content)).toEqual({
      value: { [key]: 'linkedin.com/ada' }
    });
    expect(request()).toEqual({
      url: `https://app.icypeas.com/api/${path}`,
      body: content
    });
  });

  it('reads a profile, its skills as one text', async () => {
    respond({
      success: true,
      result: {
        firstname: 'Ada',
        lid: 'ada',
        skills: [{ value: 'Maths' }, { value: 'Poetry' }],
        worksFor: [{ name: 'Acme', jobTitle: 'CTO', urn: 'urn:li:1' }]
      }
    });

    expect(await handle('profile', { url: 'linkedin.com/in/ada' })).toEqual({
      value: {
        firstname: 'Ada',
        skills: 'Maths, Poetry',
        'worksFor.0.name': 'Acme',
        'worksFor.0.jobTitle': 'CTO'
      }
    });
    expect(request().url).toBe(
      'https://app.icypeas.com/api/scrape/profile?url=linkedin.com%2Fin%2Fada'
    );
  });

  it('reads a company, a number it does not know left blank', async () => {
    respond({
      success: true,
      result: { name: 'Acme', foundedYear: '1899', numberOfEmployees: -1 }
    });

    expect(await handle('company', { url: 'linkedin.com/company/a' })).toEqual({
      value: { name: 'Acme', foundedYear: 1899, numberOfEmployees: null }
    });
    expect(request().url).toBe(
      'https://app.icypeas.com/api/scrape/company?url=linkedin.com%2Fcompany%2Fa'
    );
  });

  it.each([
    ['phone', { email: 'ada@acme.com' }, { phones: [] }],
    ['profile_url', { firstname: 'Ada', lastname: 'L' }, { result: '' }],
    ['reverse_email', { email: 'ada@acme.com' }, { result: '' }],
    ['company_url', { companyOrDomain: 'acme.com' }, { result: '' }],
    ['profile', { url: 'ada' }, { result: null }],
    ['company', { url: 'acme' }, { result: null }]
  ] as const)(
    'holds nothing when %s finds none',
    async (tool, content, body) => {
      respond({ success: true, status: 'NOT_FOUND', ...body });

      expect(await handle(tool, content)).toEqual({ value: null });
    }
  );
});
