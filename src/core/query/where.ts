import { z } from 'zod';

import dayjs from '@/shared/time/dayjs';
import { rulesQuery } from '@/shared/query/rules';
import { sort } from '@/shared/query/sort';
import { columns } from '@/shared/registries/filters/columns';
import { rules } from '@/shared/rules/match';
import { date, formatIssues, ref } from '@/shared/schema';

const order = z
  .enum(['asc', 'desc'])
  .describe('desc for the latest, most or Z first, asc for the reverse');

const dates = z.strictObject({
  from: date.optional().describe('On or after this ISO 8601 date'),
  to: date.optional().describe('Before this ISO 8601 date')
});

export const rows = z.strictObject({
  query: z
    .string()
    .max(1024)
    .optional()
    .describe(
      'Text anywhere in the row\'s text and select cells, in any case. Combine quoted phrases with uppercase AND, OR, NOT and parentheses, as "founder" OR "ceo". Words with no operator between them are one phrase, and phrases side by side must all match'
    ),
  table: ref.table.describe('The table, by its ID from table_list'),
  dateAdded: dates
    .optional()
    .describe('Only rows added to the table in this period'),
  rules: rules
    .optional()
    .describe(
      "Rules on filter_list's members for rows, joined by operator (and: all, or: any). Each rule has a member, an operator and a target: a list for exact, contains, starts, ends and their not_ forms (any item matches); a number for gt, gte, lt and lte; none for empty and not_empty. not_ operators also match empty values."
    ),
  sort: z
    .object({
      by: z
        .string()
        .refine(
          (by) => Object.hasOwn(sort.options, by) || Boolean(columns.id(by)),
          'Sort by date, or by a column member from filter_list'
        )
        .describe(
          'date: added to the table. Or a column member from filter_list'
        ),
      order
    })
    .optional()
    .describe('The order: date asc by default, with empty values last')
});

const params = z.record(z.string(), z.unknown());

const days = z.codec(
  z.string(),
  z.object({ from: z.string().optional(), to: z.string().optional() }),
  {
    decode: (value) => {
      const [from, to] = value.split('..');

      return {
        from: from || undefined,
        to: to ? dayjs.utc(to).add(1, 'day').format('YYYY-MM-DD') : undefined
      };
    },
    encode: ({ from, to }) =>
      [
        from && dayjs.utc(from).format('YYYY-MM-DD'),
        to && dayjs.utc(to).subtract(1, 'day').format('YYYY-MM-DD')
      ].join('..')
  }
);

const compact = (entries: Record<string, unknown>) =>
  Object.fromEntries(
    Object.entries(entries).filter(
      ([, value]) => value !== undefined && value !== null && value !== ''
    )
  );

const decode = (
  input: Record<string, unknown>,
  payload: z.core.ParsePayload<Record<string, unknown>>
) => {
  const ruleset = input.rules
    ? rulesQuery.codec.safeDecode(String(input.rules))
    : undefined;

  if (ruleset && !ruleset.success) {
    payload.issues.push({
      code: 'custom',
      message: formatIssues(ruleset.error),
      path: ['rules'],
      input: input.rules
    });

    return z.NEVER;
  }

  const [, by, order] =
    /^(.+)-(asc|desc)$/.exec(String(input.sort ?? '')) ?? [];

  return compact({
    query: input.query,
    table: input.table,
    dateAdded: input.dateAdded && days.decode(String(input.dateAdded)),
    rules: ruleset?.data,
    sort: by && { by, order }
  });
};

const encode = (where: Partial<z.input<typeof rows>>) =>
  compact({
    query: where.query,
    table: where.table,
    dateAdded: where.dateAdded && days.encode(where.dateAdded),
    rules: where.rules && rulesQuery.codec.encode(where.rules),
    sort: where.sort && `${where.sort.by}-${where.sort.order}`
  }) as Record<string, string>;

export const toolbar = {
  rows: z.codec(params, rows, {
    decode: (input, payload) => decode(input, payload) as z.input<typeof rows>,
    encode
  })
};
