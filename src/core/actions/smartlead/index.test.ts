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

import { smartlead } from '.';

const action = { integration: 'i3', campaign: '2710262', content: [] };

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
  smartlead.handle(null as never, action, content);

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Smartlead', () => {
  it('adds the row as a lead, its unknown keys as custom fields', async () => {
    respond({ ok: true, upload_count: 1, total_leads: 1 });

    expect(
      await handle({
        email: ' ada@example.com ',
        first_name: 'Ada',
        last_name: '',
        linkedin_profile: 'https://www.linkedin.com/in/ada',
        company_name: null,
        fit: 8
      })
    ).toEqual({ value: true });

    const [, init] = vi.mocked(fetch).mock.calls[0];

    expect(JSON.parse(init?.body as string).lead_list).toEqual([
      {
        email: 'ada@example.com',
        first_name: 'Ada',
        linkedin_profile: 'https://www.linkedin.com/in/ada',
        custom_fields: { fit: '8' }
      }
    ]);
  });

  it('takes the documented count for an added lead too', async () => {
    respond({ success: true, added_count: 1, skipped_count: 0 });

    expect(await handle({ email: 'ada@example.com' })).toEqual({ value: true });
  });

  it('reports a lead Smartlead passed over as skipped, with why', async () => {
    respond({ ok: true, upload_count: 0, already_added_to_campaign: 1 });
    expect(await handle({ email: 'ada@example.com' })).toEqual({
      value: false,
      metadata: { response: 'Skipped: already in the campaign' }
    });

    respond({
      ok: true,
      upload_count: 0,
      unsubscribed_leads: ['ada@example.com']
    });
    expect(await handle({ email: 'ada@example.com' })).toEqual({
      value: false,
      metadata: { response: 'Skipped: lead has unsubscribed' }
    });

    respond({ ok: true, upload_count: 0 });
    expect(await handle({ email: 'ada@example.com' })).toEqual({
      value: false,
      metadata: { response: 'Skipped by Smartlead' }
    });
  });

  it('refuses a row without an email', async () => {
    respond({ ok: true, upload_count: 1 });

    await expect(
      handle({ email: ' ', first_name: 'Ada' })
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    expect(fetch).not.toHaveBeenCalled();
  });
});
