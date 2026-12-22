import { validate } from 'uuid';
import { z } from 'zod';

import { slugify } from '@/shared/format';

export const uuid = (description: string, error = description): z.ZodString =>
  z
    .string({ error })
    .refine((value) => validate(value), error)
    .meta({ format: 'uuid', description });

export const ref = {
  workspace: z.string().min(1).max(128).describe("The workspace's ID"),
  table: uuid("A table's ID from table_list"),
  column: uuid("A column's ID from column_list"),
  job: uuid("A job's ID from job_list"),
  row: uuid("A row's ID from row_list"),
  integration: uuid("An integration's ID from integration_list"),
  view: uuid("A view's ID from view_list"),
  context: z
    .string()
    .min(1)
    .refine(
      (key) => slugify(key) === key,
      "An AI context entry's key from context_list"
    )
    .meta({ description: "An AI context entry's key from context_list" })
};

const iso = 'An ISO 8601 date, such as 2026-01-31 or 2026-01-31T09:00:00Z';

export const date = z.codec(
  z
    .string()
    .refine((value) => !Number.isNaN(Date.parse(value)), iso)
    .meta({ description: iso }),
  z.date(),
  {
    decode: (value) => new Date(value),
    encode: (value) => value.toISOString()
  }
);

export const page = (take: number) =>
  z.object({
    skip: z
      .number()
      .int()
      .min(0)
      .max(20_000)
      .optional()
      .describe('How many to skip, for paging'),
    take: z
      .number()
      .int()
      .min(1)
      .max(1_000)
      .optional()
      .describe(`How many to return, ${take} by default`)
  });

export const formatIssues = (error: z.ZodError): string =>
  error.issues
    .map(({ path, message }) =>
      path.length ? `${path.join('.')}: ${message}` : message
    )
    .join('\n');
