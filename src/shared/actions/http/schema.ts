import { z } from 'zod';

import { uuid } from '@/shared/schema';
import { flatten } from '@/shared/util';
import { checkUniqueKeys, content } from '../shared';

export const methods = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as const;

export type Method = (typeof methods)[number];

/** Whether a method sends its content as a query string rather than a JSON body. */
export const isQuery = (method: Method) =>
  method === 'GET' || method === 'DELETE';

const format = z
  .enum(['form', 'json'])
  .default('form')
  .describe(
    'How it writes what it sends: form, a key for each of content, or json, body as written'
  );

export type Format = z.infer<typeof format>;

type Text = string | { [key: string]: Text };

const text: z.ZodType<Text> = z.lazy(() =>
  z.union([z.string(), z.record(z.string(), text)])
);

export const form = z
  .record(z.string(), text)
  .transform((record) =>
    flatten(record, []).map(([key, value]) => ({ key, value: String(value) }))
  );

/** A name and value for each header, as a list so a blank or repeated name is caught rather than lost. */
export const headers = z
  .array(
    z.object({
      key: z
        .string()
        .trim()
        .max(100)
        .superRefine((name, ctx) => {
          const message = !name
            ? 'Name every header'
            : !/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(name)
            ? 'Not a header name'
            : ['host', 'content-length'].includes(name.toLowerCase())
            ? 'Set for you'
            : undefined;
          if (message) ctx.addIssue({ code: 'custom', message });
        }),
      value: z.string().trim().max(2000)
    })
  )
  .superRefine(checkUniqueKeys);

/** Sends each row through an HTTP connection with the method and path given, its pairs or the JSON written as a body or, for GET and DELETE, a query. */
export const http = z
  .object({
    integration: uuid(
      'The HTTP connection it calls, by its ID from integration_list',
      'Select an HTTP account'
    ),
    method: z
      .enum(methods)
      .default('POST')
      .describe(
        'The HTTP method, POST by default; GET and DELETE send a query, from a JSON object when format is json'
      ),
    path: z
      .string()
      .trim()
      .max(2000)
      .default('')
      .describe(
        "The path it calls under the connection's base URL, with what it reads in braces, such as /v1/people/{{field:<id>}}"
      ),
    format,
    content: content.default([]),
    body: z
      .string()
      .trim()
      .max(10_000)
      .default('')
      .describe(
        'The JSON it sends when format is json, with what it reads in braces inside its strings, such as {"email": "{{field:<id>}}"}; a string that is only one sends its value as it is, a number, list or object included'
      )
  })
  .superRefine(({ method, format, body }, ctx) => {
    if (format !== 'json') return;

    try {
      const value = JSON.parse(body);

      if (
        isQuery(method) &&
        (value === null || typeof value !== 'object' || Array.isArray(value))
      )
        ctx.addIssue({
          code: 'custom',
          message: 'A query needs a JSON object',
          path: ['body']
        });
    } catch {
      ctx.addIssue({
        code: 'custom',
        message: 'Enter valid JSON, with variables in quotes',
        path: ['body']
      });
    }
  });

export type Http = z.infer<typeof http>;
