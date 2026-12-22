import { z } from 'zod';

/** A search's response: the contact, with their email; its docs show only a contact with an email, so either may be missing. */
const search = z.object({
  contact: z.object({ email: z.string().nullish() }).nullish()
});

export const schema = { search };

export type Search = z.infer<typeof search>;
