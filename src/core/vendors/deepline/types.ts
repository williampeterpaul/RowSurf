import { z } from 'zod';

import type { ToolInput } from '@/shared/enrichments/shared';

const search = z
  .object({ tools: z.array(z.object({ toolId: z.string() })).default([]) })
  .transform(({ tools }) =>
    tools.map(({ toolId }) => ({ id: toolId, name: toolId }))
  );

/** A tool, its inputs read from their JSON Schema. */
const tool = z
  .object({
    toolId: z.string(),
    description: z.string(),
    inputSchema: z
      .object({
        properties: z
          .record(
            z.string(),
            z.object({
              type: z
                .union([z.string(), z.array(z.string())])
                .default('string'),
              description: z.string().default('')
            })
          )
          .default({}),
        required: z.array(z.string()).default([])
      })
      .prefault({})
  })
  .transform(({ toolId, description, inputSchema }) => ({
    id: toolId,
    name: toolId,
    description,
    inputs: Object.entries(inputSchema.properties).map(
      ([key, input]): ToolInput => ({
        key,
        types: [input.type].flat(),
        required: inputSchema.required.includes(key),
        description: input.description,
        example: ''
      })
    )
  }));

/** An execution's response, with the provider's own as `rawV2`. */
const execution = z.object({
  toolResponse: z.object({ rawV2: z.unknown().optional() })
});

export const schema = { search, tool, execution };

export type Search = z.infer<typeof search>;
export type Tool = z.infer<typeof tool>;
export type Execution = z.infer<typeof execution>;
