import { z } from 'zod';

import type { ToolInput } from '@/shared/enrichments/shared';

const entry = z.object({
  id: z.string(),
  kind: z.string(),
  name: z.string(),
  summary: z.string(),
  provider_display: z.string()
});

/** A tool after its provider. A routed tool's own name only counts its providers, so its summary names it. */
const label = (tool: z.infer<typeof entry>): string =>
  `${tool.provider_display}: ${
    tool.kind === 'routed' ? tool.summary : tool.name
  }`;

/** The tools that look something up for a row and respond with it: not those that act on the user's own account with a provider or start a background job. */
const search = z
  .object({
    results: z.array(entry.extend({ scope: z.string(), async: z.unknown() }))
  })
  .transform(({ results }) =>
    results
      .filter(
        ({ async, kind, scope }) =>
          !async && ['data', 'routed'].includes(kind) && scope !== 'own_account'
      )
      .map((result) => ({ id: result.id, name: label(result) }))
  );

const inputs = z
  .record(
    z.string(),
    z.object({
      type: z.union([z.string(), z.array(z.string())]).default('string'),
      required: z.boolean().default(false),
      note: z.string().default(''),
      example: z.unknown().default('')
    })
  )
  .transform((record) =>
    Object.entries(record).map(
      ([key, { type, required, note, example }]): ToolInput => ({
        key,
        types: [type].flat(),
        required,
        description: note,
        example: typeof example === 'string' ? example : JSON.stringify(example)
      })
    )
  );

/** A body's inputs, which some tools keep under `properties`. */
const body = z.union([
  z.object({ properties: inputs }).transform(({ properties }) => properties),
  inputs
]);

const tool = z
  .object({
    endpoint: entry.extend({
      method: z.string(),
      // Null for a tool that takes nothing.
      input: z.preprocess(
        (input) => input ?? {},
        z.object({
          note: z.string().default(''),
          pathParams: inputs.default([]),
          queryParams: inputs.default([]),
          body: body.default([])
        })
      ),
      test_request: z.object({ body: z.unknown().default(null) }).nullable()
    })
  })
  .transform(({ endpoint }) => {
    const { input } = endpoint;
    const routed = endpoint.kind === 'routed';

    return {
      id: endpoint.id,
      name: label(endpoint),
      // A routed tool's note is about its headers, which nothing here sets.
      description: routed ? '' : input.note,
      method: endpoint.method,
      /** The inputs it takes in the query string, its path's included. */
      params: input.pathParams.concat(input.queryParams),
      body: input.body,
      /** Whether its body is a list of one object. */
      isList: Array.isArray(endpoint.test_request?.body),
      /** Whether it responds with an output of Treg's own, beside the provider's response. */
      routed
    };
  });

export const schema = { search, tool };

export type Search = z.infer<typeof search>;
export type Tool = z.infer<typeof tool>;
