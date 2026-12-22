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

import { bounceban } from '.';

afterEach(() => {
  vi.unstubAllGlobals();
});

it("verifies the row's email and holds its status and score", async () => {
  const fetch = vi.fn(
    async (_url: unknown) =>
      new Response(JSON.stringify({ result: 'risky', score: 60 }), {
        headers: { 'content-type': 'application/json' }
      })
  );
  vi.stubGlobal('fetch', fetch);

  expect(
    await bounceban.handle(
      null as never,
      { integration: 'i3', content: [] },
      { email: 'ada@example.com' }
    )
  ).toEqual({ value: { status: 'risky', score: 60 } });

  expect(String(fetch.mock.calls[0][0])).toBe(
    'https://api-waterfall.bounceban.com/v1/verify/single?email=ada%40example.com'
  );
});
