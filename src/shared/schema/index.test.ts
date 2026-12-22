import { describe, it, expect } from 'vitest';
import { z } from 'zod';

import { id } from '@/shared/testing/id';

import { date, formatIssues, ref, uuid } from './index';

describe('uuid', () => {
  it('takes an ID, and refuses anything else with its description', () => {
    const table = uuid("A table's ID from table_list");

    expect(table.parse(id(1))).toBe(id(1));
    expect(table.safeParse('Leads').error?.issues[0].message).toBe(
      "A table's ID from table_list"
    );
  });

  it('tells JSON Schema it is a uuid, and which tool it comes from', () => {
    expect(z.toJSONSchema(ref.row)).toMatchObject({
      type: 'string',
      format: 'uuid',
      description: "A row's ID from row_list"
    });
  });
});

describe('date', () => {
  it('reads an ISO 8601 date, writes it back, and refuses invalid text', () => {
    const value = date.parse('2026-01-31T09:00:00.000Z');

    expect(value).toEqual(new Date('2026-01-31T09:00:00.000Z'));
    expect(z.encode(date, value)).toBe('2026-01-31T09:00:00.000Z');
    expect(date.safeParse('last week').success).toBe(false);
  });
});

describe('formatIssues', () => {
  it('names each issue by its path, and gives one with no path alone', () => {
    const schema = z.object({ name: z.string(), take: z.number() });

    expect(
      formatIssues(schema.safeParse({ take: 'x' }).error as z.ZodError)
    ).toBe(
      'name: Invalid input: expected string, received undefined\ntake: Invalid input: expected number, received string'
    );
    expect(formatIssues(z.string().safeParse(1).error as z.ZodError)).toBe(
      'Invalid input: expected string, received number'
    );
  });
});
