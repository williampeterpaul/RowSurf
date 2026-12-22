import { z } from 'zod';

/** One of a tool's inputs. */
export type ToolInput = {
  key: string;
  types: string[];
  required: boolean;
  description: string;
  example: string;
};

/** What fills each of a tool's inputs: a column picked or text typed. */
export const content = z
  .array(z.object({ key: z.string(), value: z.string().max(2000) }), {
    error: 'Fill in the inputs'
  })
  .describe(
    "Each of the tool's inputs it fills, by its key, with what fills it: text, or what a prompt reads in braces, such as {{field:<id>}}; a list or object as JSON"
  );

export type Pair = z.infer<typeof content>[number];
