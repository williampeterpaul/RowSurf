import { afterEach, expect, it, vi } from 'vitest';

vi.mock('@/core/keys', () => ({
  keys: {
    integration: vi.fn(() => ({
      id: 3,
      token: 'key',
      limits: { concurrent: 5 }
    }))
  }
}));

import { neverbounce } from '.';

afterEach(() => {
  vi.unstubAllGlobals();
});

it("verifies the row's email and holds its status", async () => {
  const fetch = vi.fn(
    async (_url: unknown) =>
      new Response(JSON.stringify({ status: 'success', result: 'catchall' }), {
        headers: { 'content-type': 'application/json' }
      })
  );
  vi.stubGlobal('fetch', fetch);

  expect(
    await neverbounce.handle(
      null as never,
      { integration: 'i3', content: [] },
      { email: 'ada@example.com' }
    )
  ).toEqual({ value: { status: 'catchall' } });

  const { searchParams } = new URL(String(fetch.mock.calls[0][0]));
  expect(searchParams.get('email')).toBe('ada@example.com');
});
