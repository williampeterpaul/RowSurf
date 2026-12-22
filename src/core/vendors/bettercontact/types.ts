import { z } from 'zod';

/** A lead to enrich, by their name and their company or its domain, with their LinkedIn profile, which helps find phones, and anything to return with them. */
export type Lead = {
  first_name: string;
  last_name: string;
  company?: string;
  company_domain?: string;
  linkedin_url?: string;
  custom_fields?: Record<string, string>;
};

const enrich = z.object({ id: z.string() });

/** An enrichment: its status, terminated once it is done, and each lead's email, with its status, and phone, null where none was found. */
const enrichment = z.object({
  status: z.string(),
  data: z
    .array(
      z.object({
        custom_fields: z
          .array(z.object({ name: z.string(), value: z.string() }))
          .nullish(),
        contact_email_address: z.string().nullish(),
        contact_email_address_status: z.string().nullish(),
        contact_phone_number: z.string().nullish()
      })
    )
    .default([])
});

export const schema = { enrich, enrichment };

export type Enrichment = z.infer<typeof enrichment>;
