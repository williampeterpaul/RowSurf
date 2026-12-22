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

import { lemlist } from '.';

const action = { integration: 'i3', campaign: 'cam_1', content: [] };

const respond = (body: unknown, status = 200, type = 'application/json') =>
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async () =>
        new Response(typeof body === 'string' ? body : JSON.stringify(body), {
          status,
          headers: { 'content-type': type }
        })
    )
  );

const handle = (content: Record<string, unknown>) =>
  lemlist.handle(null as never, action, content);

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Lemlist', () => {
  it('adds the row as a lead, every filled key alongside', async () => {
    respond({ _id: 'lea_1' });

    expect(
      await handle({
        email: ' ada@example.com ',
        linkedinUrl: '',
        firstName: 'Ada',
        companyName: null,
        fit: 8
      })
    ).toEqual({ value: true });

    const [, init] = vi.mocked(fetch).mock.calls[0];
    expect(JSON.parse(init?.body as string)).toEqual({
      email: 'ada@example.com',
      firstName: 'Ada',
      fit: '8'
    });
  });

  it('adds a lead by its LinkedIn profile alone', async () => {
    respond({ _id: 'lea_1' });

    expect(
      await handle({ linkedinUrl: 'https://www.linkedin.com/in/ada' })
    ).toEqual({ value: true });
  });

  it('reports a lead lemlist already has as skipped, with why', async () => {
    respond('Lead already in the campaign', 400, 'text/plain');
    expect(await handle({ email: 'ada@example.com' })).toEqual({
      value: false,
      metadata: { response: 'Skipped: already in the campaign' }
    });

    respond('Lead already in other campaign', 409, 'text/plain');
    expect(await handle({ email: 'ada@example.com' })).toEqual({
      value: false,
      metadata: { response: 'Skipped: already in another campaign' }
    });
  });

  it('refuses a row with neither an email nor a LinkedIn profile', async () => {
    respond({ _id: 'lea_1' });

    await expect(
      handle({ email: ' ', firstName: 'Ada' })
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    expect(fetch).not.toHaveBeenCalled();
  });
});
