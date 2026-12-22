import { z } from 'zod';

/** A contact to enrich, by their name and company or their LinkedIn profile, with the fields to find and anything to return with them. */
export type Contact = {
  first_name?: string;
  last_name?: string;
  domain?: string;
  company_name?: string;
  linkedin_url?: string;
  enrich_fields: (
    | 'contact.work_emails'
    | 'contact.personal_emails'
    | 'contact.phones'
  )[];
  custom?: Record<string, string>;
};

const enrich = z.object({ enrichment_id: z.string() });

const email = z.object({ email: z.string(), status: z.string() });

/** An enrichment: its status, FINISHED once it is done, and each contact's most probable work email, personal email and phone. */
const enrichment = z.object({
  status: z.string(),
  data: z
    .array(
      z.object({
        custom: z.record(z.string(), z.string()).nullish(),
        contact_info: z
          .object({
            most_probable_work_email: email.nullish(),
            most_probable_personal_email: email.nullish(),
            most_probable_phone: z
              .object({ number: z.string(), line_type: z.string().nullish() })
              .nullish()
          })
          .nullish()
      })
    )
    .default([])
});

export const schema = { enrich, enrichment };

export type Enrichment = z.infer<typeof enrichment>;
