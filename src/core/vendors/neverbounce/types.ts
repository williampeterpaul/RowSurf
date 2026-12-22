import { z } from 'zod';

/** A single check's response: its result, one of valid, invalid, disposable, catchall or unknown. */
const check = z.object({ result: z.string() });

export const schema = { check };

export type Check = z.infer<typeof check>;
