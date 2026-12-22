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

import { deepline } from '.';

afterEach(() => {
  vi.unstubAllGlobals();
});

it("executes a Deepline tool with its schema's inputs and holds its provider's response", async () => {
  const fetch = vi.fn();
  for (const body of [
    {
      toolId: 'acme_search',
      description: 'Searches people',
      inputSchema: {
        type: 'object',
        properties: { title: { type: 'string' }, limit: { type: 'integer' } },
        required: ['title']
      }
    },
    {
      status: 'completed',
      toolResponse: { rawV2: { data: { email: 'ada@example.com' } } }
    }
  ])
    fetch.mockResolvedValueOnce(
      new Response(JSON.stringify(body), {
        headers: { 'content-type': 'application/json' }
      })
    );
  vi.stubGlobal('fetch', fetch);

  expect(
    await deepline.handle(
      null as never,
      { integration: 'i3', tool: 'acme_search', content: [] },
      { title: 'CEO', limit: '5' }
    )
  ).toEqual({ value: { 'data.email': 'ada@example.com' } });

  const [url, init] = fetch.mock.calls[1];
  expect(String(url)).toBe(
    'https://code.deepline.com/api/v2/integrations/acme_search/execute'
  );
  expect(JSON.parse(init.body)).toEqual({
    payload: { title: 'CEO', limit: 5 }
  });
});
