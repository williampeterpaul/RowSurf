import { z } from 'zod';

/** What Instantly returns when adding leads: how many it took, and why it passed over the rest. */
const summary = z.object({
  leads_uploaded: z.number().default(0),
  skipped_count: z.number().default(0),
  duplicated_leads: z.number().default(0),
  in_blocklist: z.number().default(0),
  invalid_email_count: z.number().default(0),
  created_leads: z.array(z.object({ id: z.string().optional() })).default([])
});

const campaign = z.object({ id: z.string(), name: z.string() });

const campaigns = z.object({
  items: z.array(campaign).default([]),
  next_starting_after: z.string().nullish()
});

export const schema = { summary, campaigns };

export type Summary = z.infer<typeof summary>;
export type Campaign = z.infer<typeof campaign>;

/** A lead's own fields, by Instantly's names, and any custom variables. */
export type Lead = Record<string, unknown> & {
  custom_variables?: Record<string, string>;
};

export type Options = { skipWorkspace?: boolean; skipCampaign?: boolean };
