import { z } from 'zod';

/** An email search's response: the email and its status, valid, invalid or unknown, both null when it found none. */
const email = z.object({
  email: z.string().nullish(),
  status: z.string().nullish()
});

/** A mobile search's response: the number, null when it found none. */
const mobile = z.object({ mobile_number: z.string().nullish() });

/** A job change check's response: its status, such as NO_CHANGE or JOB_CHANGE_DETECTED, and the person's job now. */
const jobChange = z.object({
  status: z.string(),
  summary: z.string().nullish(),
  current_company: z.string().nullish(),
  current_position: z
    .object({ title: z.string().nullish(), start_date: z.string().nullish() })
    .nullish()
});

/** A role search's response: the person who holds the role, without a name when it found none. */
const role = z.object({
  name: z.string().nullish(),
  job_title: z.string().nullish(),
  profile_url: z.string().nullish()
});

/** A company's technologies, missing when it found none. */
const technographics = z.object({
  data: z.array(z.object({ name: z.string() })).default([])
});

export const schema = { email, mobile, jobChange, role, technographics };

export type Email = z.infer<typeof email>;

export type Mobile = z.infer<typeof mobile>;

export type JobChange = z.infer<typeof jobChange>;

export type Role = z.infer<typeof role>;

export type Technographics = z.infer<typeof technographics>;
