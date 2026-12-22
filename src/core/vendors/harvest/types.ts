import { z } from 'zod';

const names = z.array(z.string()).transform((names) => names.join(', '));

const position = z.object({
  position: z.string().nullish(),
  companyName: z.string().nullish(),
  companyLinkedinUrl: z.string().nullish(),
  duration: z.string().nullish()
});

/** A profile's response: its main details, with its top skills as one text. */
const profile = z.object({
  element: z
    .object({
      firstName: z.string().nullish(),
      lastName: z.string().nullish(),
      headline: z.string().nullish(),
      about: z.string().nullish(),
      linkedinUrl: z.string().nullish(),
      location: z.object({ linkedinText: z.string().nullish() }).nullish(),
      followerCount: z.number().nullish(),
      topSkills: names.nullish(),
      currentPosition: z.array(position).nullish(),
      experience: z.array(position).nullish(),
      education: z
        .array(
          z.object({
            schoolName: z.string().nullish(),
            degree: z.string().nullish(),
            fieldOfStudy: z.string().nullish()
          })
        )
        .nullish()
    })
    .nullish()
});

/** A company's response: its main details, with its specialities as one text. */
const company = z.object({
  element: z
    .object({
      name: z.string().nullish(),
      tagline: z.string().nullish(),
      description: z.string().nullish(),
      website: z.string().nullish(),
      linkedinUrl: z.string().nullish(),
      companyType: z.string().nullish(),
      foundedOn: z.object({ year: z.number().nullish() }).nullish(),
      employeeCount: z.number().nullish(),
      employeeCountRange: z
        .object({ start: z.number().nullish(), end: z.number().nullish() })
        .nullish(),
      followerCount: z.number().nullish(),
      specialities: names.nullish(),
      industries: z.array(z.object({ name: z.string().nullish() })).nullish(),
      locations: z
        .array(
          z.object({
            city: z.string().nullish(),
            country: z.string().nullish(),
            headquarter: z.boolean().nullish()
          })
        )
        .nullish()
    })
    .nullish()
});

/** A page of posts. */
const posts = z.object({
  elements: z.array(
    z.object({
      content: z.string().nullish(),
      linkedinUrl: z.string().nullish(),
      postedAt: z.object({ date: z.string().nullish() }).nullish(),
      engagement: z
        .object({
          likes: z.number().nullish(),
          comments: z.number().nullish()
        })
        .nullish()
    })
  )
});

export const schema = { profile, company, posts };

export type Profile = z.infer<typeof profile>;

export type Company = z.infer<typeof company>;

export type Posts = z.infer<typeof posts>;
