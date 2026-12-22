import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/core/request/public', () => ({ request: vi.fn() }));

import { request } from '@/core/request/public';
import { webhook } from '.';

const requestMock = vi.mocked(request);

const action = { endpoint: 'https://example.com/hook', content: [] };

const handle = () => webhook.handle(null as never, action, { name: 'ada' });

beforeEach(() => {
  requestMock.mockReset();
});

describe('Webhook', () => {
  it('posts the content as JSON, holding true when the endpoint says nothing', async () => {
    requestMock.mockResolvedValueOnce(null);

    expect(await handle()).toEqual({ value: true });

    const [call] = requestMock.mock.calls[0];

    expect(call).toMatchObject({
      method: 'POST',
      url: 'https://example.com/hook',
      body: JSON.stringify({ name: 'ada' }, null, 2)
    });
    expect(call.headers.get('content-type')).toBe('application/json');
  });

  it('nests a key with dots, such as company.name', async () => {
    requestMock.mockResolvedValueOnce(null);

    await webhook.handle(null as never, action, {
      name: 'ada',
      'company.name': 'Acme'
    });

    expect(requestMock.mock.calls[0][0]).toMatchObject({
      body: JSON.stringify({ name: 'ada', company: { name: 'Acme' } }, null, 2)
    });
  });

  it('keeps what the endpoint said, trimmed', async () => {
    requestMock.mockResolvedValueOnce(' Queued\n');

    expect(await handle()).toEqual({
      value: true,
      metadata: { response: 'Queued' }
    });
  });
});
