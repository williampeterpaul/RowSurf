import { z } from 'zod';

const campaign = z
  .object({ _id: z.string(), name: z.string() })
  .transform(({ _id, name }) => ({ id: _id, name }));

const campaigns = z.union([
  z.array(campaign),
  z
    .object({ campaigns: z.array(campaign).default([]) })
    .transform((body) => body.campaigns)
]);

export const schema = { campaigns };

export type Campaign = z.infer<typeof campaign>;

export type Lead = Record<string, string>;

export type Options = { deduplicate?: boolean };
