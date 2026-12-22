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

import { plusvibe } from '.';

const action = {
  integration: 'i3',
  campaign: { id: 'c1', workspace: 'pw1' },
  content: []
};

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
  plusvibe.handle(null as never, action, content);

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('PlusVibe', () => {
  it("adds the row as a lead to the campaign's workspace, its unknown keys as custom variables", async () => {
    respond({ status: 'success', leads_uploaded: 1 });

    expect(
      await handle({
        email: ' ada@example.com ',
        first_name: 'Ada',
        last_name: '',
        company_name: null,
        fit: 8
      })
    ).toEqual({ value: true });

    const [, init] = vi.mocked(fetch).mock.calls[0];
    const body = JSON.parse(init?.body as string);

    expect(body.workspace_id).toBe('pw1');
    expect(body.leads).toEqual([
      {
        email: 'ada@example.com',
        first_name: 'Ada',
        custom_variables: { fit: '8' }
      }
    ]);
  });

  it('reports a lead PlusVibe passed over as skipped, with why', async () => {
    respond({ status: 'success', leads_uploaded: 0, already_in_campaign: 1 });
    expect(await handle({ email: 'ada@example.com' })).toEqual({
      value: false,
      metadata: { response: 'Skipped: already in the campaign' }
    });

    respond({ status: 'success', leads_uploaded: 0, overflowed_lead_count: 1 });
    expect(await handle({ email: 'ada@example.com' })).toEqual({
      value: false,
      metadata: { response: "Skipped: the plan's lead limit is reached" }
    });

    respond({ status: 'success', leads_uploaded: 0 });
    expect(await handle({ email: 'ada@example.com' })).toEqual({
      value: false,
      metadata: { response: 'Skipped by PlusVibe' }
    });
  });

  it('refuses a row without an email', async () => {
    respond({ status: 'success', leads_uploaded: 1 });

    await expect(
      handle({ email: ' ', first_name: 'Ada' })
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    expect(fetch).not.toHaveBeenCalled();
  });
});
