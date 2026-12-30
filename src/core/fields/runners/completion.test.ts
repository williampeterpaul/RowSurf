import { expect, it } from 'vitest';

import { config } from '@/core/config';
import integrations from '@/core/services/integrations';
import { openDb } from '@/core/testing/db';
import { fetchCall, stubJson } from '@/core/testing/fetch';

import { completion } from './completion';

it("calls the model picked with its provider's key, and holds an option as it was written", async () => {
  config.secret = 'test-secret';
  const db = openDb();
  for (const provider of ['OpenAI', 'Claude'])
    integrations.create(db, { provider, name: provider, token: provider });
  stubJson({
    type: 'message',
    content: [{ type: 'text', text: '{"value":"Not A Fit"}' }],
    usage: { input_tokens: 10, output_tokens: 5 }
  });

  expect(
    await completion.execute(
      {
        control: 'select',
        metadata: {
          model: 'claude-sonnet-5-6',
          options: ['Good fit', 'Not a fit']
        }
      } as never,
      'Is it a fit?',
      db
    )
  ).toEqual({ value: 'Not a fit' });

  const { headers, body } = fetchCall();

  expect(headers.get('x-api-key')).toBe('Claude');
  expect(body.model).toBe('claude-sonnet-5-6');
});
