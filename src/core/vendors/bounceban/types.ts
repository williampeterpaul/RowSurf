import { z } from 'zod';

/** A verification's response: its result, one of deliverable, risky, undeliverable or unknown, and its score, up to 100. */
const verification = z.object({ result: z.string(), score: z.number() });

export const schema = { verification };

export type Verification = z.infer<typeof verification>;
