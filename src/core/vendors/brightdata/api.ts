import type { Capacity } from '@/core/rates/provider';
import { AccountApi, auth } from '@/core/vendors/account';

import { datasets, schema, type Scrape, type Snapshot } from './types';

/** Bright Data's Web Scraper API (docs.brightdata.com): records scraped from URLs by a dataset's scraper, billed per record. */
export class BrightDataApi extends AccountApi {
  readonly capacity: Capacity = {
    name: 'brightdata',
    concurrent: 10,
    limits: []
  };
  protected base = 'https://api.brightdata.com/datasets/v3';
  protected auth = auth.bearer;
  // A scrape responds within a minute, with its records or the snapshot it moved to, so the timeout is longer than that.
  protected timeout = 90_000;

  /** Lists a dataset's newest snapshot, which costs nothing. */
  async test(): Promise<void> {
    await this.get('/snapshots', { dataset_id: datasets.profile, limit: 1 });
  }

  /** Scrapes one URL with a dataset's scraper, keeping only the fields named, separated by pipes, if any. */
  async scrape(input: {
    dataset_id: string;
    url: string;
    custom_output_fields?: string;
  }): Promise<Scrape> {
    return schema.scrape.parse(
      await this.request({
        url: `${this.base}/scrape`,
        method: 'POST',
        params: {
          dataset_id: input.dataset_id,
          format: 'json',
          include_errors: true,
          custom_output_fields: input.custom_output_fields
        },
        body: [{ url: input.url }]
      })
    );
  }

  /** Reads a snapshot's records once they are ready, or how far it has got. */
  async read(id: string): Promise<Snapshot> {
    return schema.snapshot.parse(
      await this.get(`/snapshot/${encodeURIComponent(id)}`, { format: 'json' })
    );
  }
}
