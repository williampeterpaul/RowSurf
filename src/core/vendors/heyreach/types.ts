import { z } from 'zod';

const summary = z.object({
  addedLeadsCount: z.number().catch(0),
  updatedLeadsCount: z.number().catch(0)
});

const campaign = z.object({ id: z.coerce.string(), name: z.string() });

const campaigns = z.object({
  totalCount: z.number().catch(0),
  items: z.array(campaign).default([])
});

export const schema = { summary, campaigns };

export type Summary = z.infer<typeof summary>;
export type Campaign = z.infer<typeof campaign>;

export type Lead = Record<string, unknown> & {
  customUserFields?: { name: string; value: string }[];
};
