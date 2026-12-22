import { z } from 'zod';

import { NotFound } from '@/core/errors';
import { query } from '@/core/query/rows';
import { ref } from '@/shared/schema';
import { members, type Member } from '@/shared/registries/filters/members';
import { defineTool } from './types';

const valuesMax = 25;

const summary = (filter: Member) => {
  const values = (filter.options ?? []).map(({ value }) => value);

  return {
    member: filter.member,
    label: filter.label,
    group: filter.group,
    operators: members.operators[filter.control],
    ...(values.length &&
      (values.length > valuesMax ? { count: values.length } : { values }))
  };
};

const list = defineTool({
  name: 'filter_list',
  title: 'List filters',
  description: `List the filters that row_list rules can use on a table's rows: the tables a row is in, and the table's columns. Each filter has its member, which a rule names, its operators, and its values when it has a fixed set. A filter with more than ${valuesMax} values has their count instead: call again with member and query to search them. row_list can also sort by a column's member.`,
  capability: 'read',

  input: z.object({
    table: ref.table.describe('The table, by its ID from table_list'),
    member: z
      .string()
      .max(200)
      .optional()
      .describe("One filter's member, to list its values"),
    query: z
      .string()
      .max(200)
      .optional()
      .describe(
        'With member, only its values with this text in their value or label'
      )
  }),

  async execute(db, scope, { table, member, query: text }) {
    const filters = query.filters(db, scope, table);

    if (!member) return { filters: filters.map(summary) };

    const filter = filters.find((entry) => entry.member === member);

    if (!filter) throw new NotFound('Filter', member);

    return {
      ...summary(filter),
      values: (filter.options ?? [])
        .filter(({ value, label }) =>
          `${value} ${label}`.toLowerCase().includes((text ?? '').toLowerCase())
        )
        .slice(0, 50)
    };
  }
});

export default [list];
