import { afterEach, describe, expect, it, vi } from 'vitest';

import type Integration from '@/shared/entities/integration';

import { BrightDataApi } from './api';
import { datasets } from './types';
import { id } from '@/shared/testing/id';

const account = new BrightDataApi({
  id: id(3),
  token: 'key',
  limits: { concurrent: 10 }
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
    url: new URL(String(url)),
    headers: new Headers(init?.headers),
    init,
    body: init?.body && JSON.parse(init.body as string)
  };
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Bright Data', () => {
  it('checks its key by listing a snapshot', async () => {
    respond([]);

    await account.test();

    const { url, headers } = request();
    expect(url.toString()).toBe(
      `https://api.brightdata.com/datasets/v3/snapshots?dataset_id=${datasets.profile}&limit=1`
    );
    expect(headers.get('authorization')).toBe('Bearer key');
  });

  it('scrapes a URL with a dataset, keeping the fields named', async () => {
    respond([{ name: 'Ada Lovelace' }]);

    expect(
      await account.scrape({
        dataset_id: datasets.profile,
        url: 'https://www.linkedin.com/in/ada',
        custom_output_fields: 'name|about'
      })
    ).toEqual([{ name: 'Ada Lovelace' }]);

    const { url, init, body } = request();
    expect(url.pathname).toBe('/datasets/v3/scrape');
    expect(init?.method).toBe('POST');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      dataset_id: datasets.profile,
      format: 'json',
      include_errors: 'true',
      custom_output_fields: 'name|about'
    });
    expect(body).toEqual([{ url: 'https://www.linkedin.com/in/ada' }]);
  });

  it('keeps every field when it names none', async () => {
    respond([]);

    await account.scrape({
      dataset_id: datasets.company,
      url: 'https://www.linkedin.com/company/x'
    });

    expect(request().url.searchParams.has('custom_output_fields')).toBe(false);
  });

  it('returns the snapshot a scrape moved to, and reads how far it has got', async () => {
    respond(
      { snapshot_id: 's_1', message: 'Your request is still in progress' },
      202
    );
    expect(
      await account.scrape({
        dataset_id: datasets.profile,
        url: 'https://www.linkedin.com/in/ada'
      })
    ).toEqual({
      snapshot_id: 's_1',
      message: 'Your request is still in progress'
    });

    respond({ status: 'running', message: 'Snapshot is not ready yet' }, 202);
    expect(await account.read('s_1')).toEqual({
      status: 'running',
      message: 'Snapshot is not ready yet'
    });
    expect(request().url.toString()).toBe(
      'https://api.brightdata.com/datasets/v3/snapshot/s_1?format=json'
    );
  });
});
