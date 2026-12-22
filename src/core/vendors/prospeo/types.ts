import { z } from 'zod';

/** A person to enrich, by their name and company, their LinkedIn profile or their email. */
export type Person = {
  first_name?: string;
  last_name?: string;
  full_name?: string;
  linkedin_url?: string;
  email?: string;
  company_name?: string;
  company_website?: string;
  company_linkedin_url?: string;
};

/** An enrichment: the person's email and mobile, each VERIFIED or UNAVAILABLE, and masked until it is revealed. */
const enrichment = z.object({
  person: z.object({
    email: z
      .object({
        status: z.string(),
        revealed: z.boolean(),
        email: z.string().nullish()
      })
      .nullish(),
    mobile: z
      .object({
        status: z.string(),
        revealed: z.boolean(),
        mobile: z.string().nullish()
      })
      .nullish()
  })
});

const names = z.array(z.string()).transform((names) => names.join(', '));

/** A company's details, each null when Prospeo doesn't know it, with its keywords, job titles and technologies each as one text. */
const company = z.object({
  company: z.object({
    name: z.string().nullish(),
    domain: z.string().nullish(),
    description: z.string().nullish(),
    industry: z.string().nullish(),
    type: z.string().nullish(),
    founded: z.number().nullish(),
    employee_count: z.number().nullish(),
    employee_range: z.string().nullish(),
    revenue_range_printed: z.string().nullish(),
    linkedin_url: z.string().nullish(),
    keywords: names.nullish(),
    location: z
      .object({
        city: z.string().nullish(),
        state: z.string().nullish(),
        country: z.string().nullish()
      })
      .nullish(),
    phone_hq: z.object({ phone_hq: z.string().nullish() }).nullish(),
    funding: z
      .object({
        total_funding_printed: z.string().nullish(),
        latest_funding_stage: z.string().nullish(),
        latest_funding_date: z.string().nullish()
      })
      .nullish(),
    job_postings: z
      .object({
        active_count: z.number().nullish(),
        active_titles: names.nullish()
      })
      .nullish(),
    technology: z.object({ technology_names: names.nullish() }).nullish()
  })
});

export const schema = { enrichment, company };

export type Enrichment = z.infer<typeof enrichment>;

export type Company = z.infer<typeof company>;
