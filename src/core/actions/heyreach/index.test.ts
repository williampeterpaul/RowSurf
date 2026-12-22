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

import { heyreach } from '.';

const action = { integration: 'i3', campaign: '274079', content: [] };

const profile = 'https://www.linkedin.com/in/ada';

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

const handle = (content: Record<string, unknown>) =>
  heyreach.handle(null as never, action, content);

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('HeyReach', () => {
  it('adds the row as a lead, its unknown keys as custom fields', async () => {
    respond({ addedLeadsCount: 1, updatedLeadsCount: 0, failedLeadsCount: 0 });

    expect(
      await handle({
        profileUrl: ` ${profile} `,
        firstName: 'Ada',
        lastName: '',
        emailAddress: null,
        companyName: 'Analytical',
        fit: 8
      })
    ).toEqual({ value: true });

    const [, init] = vi.mocked(fetch).mock.calls[0];

    expect(JSON.parse(init?.body as string).accountLeadPairs).toEqual([
      {
        lead: {
          profileUrl: profile,
          firstName: 'Ada',
          companyName: 'Analytical',
          customUserFields: [{ name: 'fit', value: '8' }]
        }
      }
    ]);
  });

  it('reports a lead HeyReach passed over as skipped, with why', async () => {
    respond({ addedLeadsCount: 0, updatedLeadsCount: 1, failedLeadsCount: 0 });
    expect(await handle({ profileUrl: profile })).toEqual({
      value: false,
      metadata: { response: 'Skipped: already in the campaign' }
    });

    respond({ addedLeadsCount: 0, updatedLeadsCount: 0, failedLeadsCount: 1 });
    expect(await handle({ profileUrl: profile })).toEqual({
      value: false,
      metadata: { response: 'Skipped by HeyReach' }
    });
  });

  it('refuses a row without a LinkedIn profile', async () => {
    respond({ addedLeadsCount: 1 });

    await expect(
      handle({ profileUrl: ' ', emailAddress: 'ada@example.com' })
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    expect(fetch).not.toHaveBeenCalled();
  });
});
