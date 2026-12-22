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

import { instantly } from '.';

const campaign = '0f6f1c1e-6c3a-4c3e-9a51-4c2b7d1f0a11';
const action = {
  integration: 'i3',
  campaign,
  skipWorkspace: true,
  content: []
};

const summary = (fields: Record<string, unknown>) =>
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async () =>
        new Response(
          JSON.stringify({ status: 'success', total_sent: 1, ...fields }),
          { headers: { 'content-type': 'application/json' } }
        )
    )
  );

const handle = (content: Record<string, unknown>) =>
  instantly.handle(null as never, action, content);

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Instantly', () => {
  it('adds the row as a lead, its unknown keys as custom variables', async () => {
    summary({ leads_uploaded: 1, created_leads: [{ index: 0, id: 'lead-1' }] });

    expect(
      await handle({
        email: ' ada@example.com ',
        first_name: 'Ada',
        last_name: '',
        company_name: null,
        fit: 8,
        note: 'Warm'
      })
    ).toEqual({ value: true, metadata: { response: 'lead-1' } });

    const [url, init] = vi.mocked(fetch).mock.calls[0];

    expect(String(url)).toBe('https://api.instantly.ai/api/v2/leads/add');
    expect(init?.method).toBe('POST');
    expect(new Headers(init?.headers).get('authorization')).toBe('Bearer key');
    expect(JSON.parse(init?.body as string)).toEqual({
      campaign_id: campaign,
      leads: [
        {
          email: 'ada@example.com',
          first_name: 'Ada',
          custom_variables: { fit: '8', note: 'Warm' }
        }
      ],
      skip_if_in_workspace: true,
      skip_if_in_campaign: false
    });
  });

  it('reports a lead Instantly passed over as skipped, with why', async () => {
    summary({ leads_uploaded: 0, skipped_count: 1 });
    expect(await handle({ email: 'ada@example.com' })).toEqual({
      value: false,
      metadata: { response: 'Skipped: already a lead' }
    });

    summary({ leads_uploaded: 0, invalid_email_count: 1 });
    expect(await handle({ email: 'ada@example' })).toEqual({
      value: false,
      metadata: { response: 'Skipped: invalid email' }
    });
  });

  it('refuses a row without an email', async () => {
    summary({ leads_uploaded: 1 });

    await expect(
      handle({ email: ' ', first_name: 'Ada' })
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    expect(fetch).not.toHaveBeenCalled();
  });
});
