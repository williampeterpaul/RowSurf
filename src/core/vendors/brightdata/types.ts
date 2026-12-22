import { z } from 'zod';

/** The scrapers this client asks, by their dataset's ID: each takes a URL of its kind. */
export const datasets = {
  profile: 'gd_l1viktl72bvl7bjuj0',
  company: 'gd_l1vikfnt1wgvvqz95w'
} as const;

const records = z.array(z.record(z.string(), z.unknown()));

/** A scrape's response: its records or, when it runs past a minute, the snapshot they will be in. */
const scrape = z.union([
  records,
  z.object({
    snapshot_id: z.string().optional(),
    message: z.string().optional()
  })
]);

/** A snapshot's response: its records once it is ready, or how far it has got. */
const snapshot = z.union([
  records,
  z.object({ status: z.string().optional(), message: z.string().optional() })
]);

export const schema = { scrape, snapshot };

export type Scrape = z.infer<typeof scrape>;

export type Snapshot = z.infer<typeof snapshot>;
