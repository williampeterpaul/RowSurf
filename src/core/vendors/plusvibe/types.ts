import { z } from 'zod';

const count = z.number().catch(0);

const summary = z.object({
  leads_uploaded: count,
  already_in_campaign: count,
  invalid_email_count: count,
  overflowed_lead_count: count,
  skipped: count
});

const workspace = z
  .object({ _id: z.string(), name: z.string() })
  .transform(({ _id, name }) => ({ id: _id, name }));

const workspaces = z
  .object({ workspaces: z.array(workspace).default([]) })
  .transform((body) => body.workspaces);

const campaigns = z.object({
  data: z
    .array(z.object({ id: z.string(), camp_name: z.string() }))
    .default([]),
  has_more: z.boolean().catch(false),
  next_starting_after: z.string().nullish()
});

export const schema = { summary, workspaces, campaigns };

export type Summary = z.infer<typeof summary>;
export type Workspace = z.infer<typeof workspace>;
export type Campaign = { id: string; name: string };
export type Group = Workspace & { campaigns: Campaign[] };

export type Lead = Record<string, unknown> & {
  custom_variables?: Record<string, string>;
};

export type Options = { skipWorkspace?: boolean; skipCampaign?: boolean };
