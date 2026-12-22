import { z } from 'zod';

/** A check's response: its result, one of ok, catch_all, unknown, disposable or invalid. */
const check = z.object({ result: z.string() });

export const schema = { check };

export type Check = z.infer<typeof check>;
