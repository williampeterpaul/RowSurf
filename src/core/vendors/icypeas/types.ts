import { z } from 'zod';

/** A search as Icypeas keeps it: its status and, once it is done, the emails it found with how sure it is of each. */
const item = z.object({
  status: z.string(),
  results: z
    .object({
      emails: z
        .array(z.object({ email: z.string(), certainty: z.string().nullish() }))
        .default([])
    })
    .nullish()
});

const search = z.object({ item: z.object({ _id: z.string() }) });

const result = z.object({ items: z.array(item).min(1) });

/** A phone search's response: the numbers it found, best match first. */
const phones = z.object({ phones: z.array(z.string()) });

/** A URL search's response: the LinkedIn URL, blank when it found none. */
const url = z.object({ result: z.string().nullish() });

const names = z
  .array(z.object({ value: z.string() }))
  .transform((names) => names.map(({ value }) => value).join(', '));

/** A number, which Icypeas gives as -1 when it doesn't know it. */
const number = z.coerce
  .number()
  .transform((value) => (value === -1 ? null : value));

const revenue = z.object({
  amount: z.number().nullish(),
  unit: z.string().nullish(),
  currency: z.string().nullish()
});

const address = z.object({
  addressLocality: z.string().nullish(),
  addressRegion: z.string().nullish(),
  addressCountry: z.string().nullish()
});

const job = z.object({
  name: z.string().nullish(),
  jobTitle: z.string().nullish(),
  startDate: z.string().nullish()
});

/** A profile's response: its main details, with the jobs it holds now under worksFor and its past ones under alumniOf, and its skills as one text. */
const profile = z.object({
  result: z
    .object({
      firstname: z.string().nullish(),
      lastname: z.string().nullish(),
      headline: z.string().nullish(),
      description: z.string().nullish(),
      url: z.string().nullish(),
      numOfConnections: z.number().nullish(),
      address: address.nullish(),
      skills: names.nullish(),
      worksFor: z.array(job).nullish(),
      alumniOf: z
        .array(job.extend({ endDate: z.string().nullish() }))
        .nullish(),
      educations: z
        .array(
          z.object({ name: z.string().nullish(), degree: z.string().nullish() })
        )
        .nullish()
    })
    .nullish()
});

/** A company's response: its main details, with its specialties as one text. */
const company = z.object({
  result: z
    .object({
      name: z.string().nullish(),
      description: z.string().nullish(),
      website: z.string().nullish(),
      url: z.string().nullish(),
      phone: z.string().nullish(),
      industry: z.string().nullish(),
      type: z.string().nullish(),
      foundedYear: number.nullish(),
      numberOfEmployees: number.nullish(),
      headcountRange: z.string().nullish(),
      specialties: names.nullish(),
      address: address.nullish(),
      estimatedRevenuRange: z
        .object({
          estimatedMinRevenue: revenue.nullish(),
          estimatedMaxRevenue: revenue.nullish()
        })
        .nullish()
    })
    .nullish()
});

export const schema = { search, result, phones, url, profile, company };

export type Item = z.infer<typeof item>;

export type Phones = z.infer<typeof phones>;

export type Url = z.infer<typeof url>;

export type Profile = z.infer<typeof profile>;

export type Company = z.infer<typeof company>;
