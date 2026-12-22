import { z } from 'zod';

const count = z.preprocess(
  (value) => (Array.isArray(value) ? value.length : value),
  z.number().catch(0)
);

const summary = z.object({
  upload_count: count,
  added_count: count,
  already_added_to_campaign: count,
  duplicate_count: count,
  invalid_email_count: count,
  block_count: count,
  bounce_count: count,
  unsubscribed_leads: count,
  is_lead_limit_exhausted: z.boolean().catch(false)
});

const campaign = z.object({ id: z.coerce.string(), name: z.string() });

const campaigns = z.union([
  z.array(campaign),
  z
    .object({ campaigns: z.array(campaign).default([]) })
    .transform((body) => body.campaigns)
]);

export const schema = { summary, campaigns };

export type Summary = z.infer<typeof summary>;
export type Campaign = z.infer<typeof campaign>;

export type Lead = Record<string, unknown> & {
  custom_fields?: Record<string, string>;
};

export type Options = { otherCampaigns?: boolean };
