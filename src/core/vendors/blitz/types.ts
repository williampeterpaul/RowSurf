import { z } from 'zod';

/** An email search's response: whether it found a work email, and the email when it did. */
const email = z.object({ found: z.boolean(), email: z.string().nullish() });

/** A reverse email search's response: the person, null when it found no one. */
const person = z.object({
  person: z
    .object({
      full_name: z.string().nullish(),
      headline: z.string().nullish(),
      about_me: z.string().nullish(),
      linkedin_url: z.string().nullish(),
      location: z
        .object({
          city: z.string().nullish(),
          state_code: z.string().nullish(),
          country_code: z.string().nullish()
        })
        .nullish(),
      experiences: z
        .array(
          z.object({
            job_title: z.string().nullish(),
            company_name: z.string().nullish(),
            company_domain: z.string().nullish(),
            job_start_date: z.string().nullish(),
            job_end_date: z.string().nullish()
          })
        )
        .nullish()
    })
    .nullish()
});

/** A domain search's response: the company's name and LinkedIn page, both missing when it found none. */
const page = z.object({
  company_name: z.string().nullish(),
  company_linkedin_url: z.string().nullish()
});

/** A growth search's response: a count for each of 12 months, or none when it doesn't know the company. */
const growth = z.object({
  months: z.array(z.object({ month: z.string(), count: z.number() }))
});

export const schema = { email, person, page, growth };

export type Email = z.infer<typeof email>;

export type Person = z.infer<typeof person>;

export type Page = z.infer<typeof page>;

export type Growth = z.infer<typeof growth>;
