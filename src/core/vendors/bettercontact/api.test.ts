import { afterEach, describe, expect, it, vi } from 'vitest';

import type Integration from '@/shared/entities/integration';

import { BetterContactApi } from './api';
import { id } from '@/shared/testing/id';

const account = new BetterContactApi({
  id: id(3),
  token: 'key',
  limits: { concurrent: 5 }
} as Integration);

const respond = (body: unknown, status = 200) =>
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async () =>
        new Response(JSON.stringify(body), {
          status,
          headers: { 'content-type': 'application/json' }
        })
    )
  );

const request = () => {
  const [url, init] = vi.mocked(fetch).mock.calls[0];
  return {
    url: String(url),
    headers: new Headers(init?.headers),
    body: init?.body && JSON.parse(init.body as string)
  };
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('BetterContact', () => {
  it('checks its key, sent in its own header', async () => {
    respond({ success: true, credits_left: 32377, email: 'ada@example.com' });

    await account.test();

    const { url, headers } = request();
    expect(url).toBe('https://app.bettercontact.rocks/api/v2/account');
    expect(headers.get('x-api-key')).toBe('key');
    expect(headers.get('authorization')).toBeNull();
  });

  it('starts an enrichment, returning its ID', async () => {
    respond({ success: true, id: 'r1', message: 'Processing...' }, 201);

    const input = {
      data: [
        {
          first_name: 'Ada',
          last_name: 'Lovelace',
          company_domain: 'example.com',
          custom_fields: { row: 'r1' }
        }
      ],
      enrich_email_address: true,
      enrich_phone_number: true
    };

    expect(await account.enrich(input)).toBe('r1');

    const { url, body } = request();
    expect(url).toBe('https://app.bettercontact.rocks/api/v2/async');
    expect(body).toEqual(input);
  });

  it('reads an enrichment while it is processing and once it is terminated', async () => {
    respond(
      {
        id: 'r1',
        status: 'processing',
        credits_left: 331,
        message: 'Enrichment is not terminated yet. Please try later'
      },
      202
    );

    expect(await account.read('r1')).toEqual({
      status: 'processing',
      data: []
    });
    expect(request().url).toBe(
      'https://app.bettercontact.rocks/api/v2/async/r1'
    );

    respond({
      id: 'r1',
      status: 'terminated',
      credits_consumed: 11,
      credits_left: 320,
      data: [
        {
          enriched: true,
          custom_fields: [{ name: 'row', value: 'r1', position: 0 }],
          contact_first_name: 'Ada',
          contact_email_address: 'ada@example.com',
          contact_email_address_status: 'deliverable',
          contact_phone_number: '+15550100100'
        }
      ]
    });

    expect(await account.read('r1')).toEqual({
      status: 'terminated',
      data: [
        {
          custom_fields: [{ name: 'row', value: 'r1' }],
          contact_email_address: 'ada@example.com',
          contact_email_address_status: 'deliverable',
          contact_phone_number: '+15550100100'
        }
      ]
    });
  });
});
