import { sql, type SQL } from 'drizzle-orm';

import type { Rule, Ruleset, Operator } from '@/shared/rules/match';

/**
 * What a member is a column of. Brought by the caller, since a member only means
 * something against the table being filtered. A column of numbers is named as
 * `number`, which a rule compares as numbers. A member held in rows of another
 * table names where they are `from`, `where` they belong to the row filtered,
 * and the column each holds its `value` in.
 */
export type ColumnMap = Record<
  string,
  string | { number: string } | { from: string; where: string; value: string }
>;

const comparisons: Partial<Record<Operator, string>> = {
  gt: '>',
  gte: '>=',
  lt: '<',
  lte: '<='
};

const patterns: Partial<Record<Operator, (target: string) => string>> = {
  contains: (target) => `%${target}%`,
  starts: (target) => `${target}%`,
  ends: (target) => `%${target}`
};

function test(
  operator: Operator,
  column: string,
  number: boolean,
  targets: string[]
): SQL | null {
  const comparison = comparisons[operator];
  const pattern = patterns[operator];
  const target = sql.raw(column);

  // A column of numbers compares them as it orders them, which its index serves; any other
  // compares the number its text reads as.
  if (comparison)
    return sql`${number ? target : sql`CAST(${target} AS NUMERIC)`} ${sql.raw(
      comparison
    )} ${parseFloat(targets[0])}`;

  if (pattern) {
    const parts = targets.map((value) => sql`${target} LIKE ${pattern(value)}`);

    return sql`(${sql.join(parts, sql` OR `)})`;
  }

  if (operator !== 'exact') return null;

  const [values, collate] = number
    ? [targets.map(Number), sql``]
    : [targets, sql.raw(' COLLATE NOCASE')];

  return values.length === 1
    ? sql`${target} = ${values[0]}${collate}`
    : sql`${target}${collate} IN (${sql.join(
        values.map((value) => sql`${value}`),
        sql`, `
      )})`;
}

function ruleToSQL(rule: Rule, columns: ColumnMap): SQL | null {
  const column = columns[rule.member];
  if (!column) return null;

  const targets = (
    Array.isArray(rule.target) ? rule.target : [rule.target]
  ).map(String);
  const negated = rule.operator.startsWith('not_');
  const operator = rule.operator.replace('not_', '') as Operator;

  if (typeof column !== 'string' && 'from' in column) {
    const rows = sql.raw(`SELECT 1 FROM ${column.from} WHERE ${column.where}`);

    if (rule.operator === 'empty') return sql`NOT EXISTS (${rows})`;
    if (rule.operator === 'not_empty') return sql`EXISTS (${rows})`;

    const clause = test(operator, column.value, false, targets);
    if (!clause) return null;

    const match = sql`EXISTS (${rows} AND ${clause})`;

    return negated ? sql`NOT ${match}` : match;
  }

  const [number, expression] =
    typeof column === 'string' ? [false, column] : [true, column.number];
  const whereEmpty = sql.raw(`(${expression} IS NULL OR ${expression} = '')`);

  if (rule.operator === 'empty') return whereEmpty;
  if (rule.operator === 'not_empty') return sql`NOT ${whereEmpty}`;

  const clause = test(operator, expression, number, targets);

  return clause && negated
    ? sql`(${sql.raw(expression)} IS NULL OR NOT (${clause}))`
    : clause;
}

/**
 * Renders a ruleset as a SQL predicate. A rule naming a member the caller has no
 * column for is dropped rather than refused: a ruleset outlives the shape it was
 * written against, and a filter that cannot be expressed should narrow nothing.
 */
export function where(ruleset: Ruleset, columns: ColumnMap): SQL | undefined {
  const parts = (ruleset?.rules ?? [])
    .map((term) =>
      'rules' in term ? where(term, columns) : ruleToSQL(term, columns)
    )
    .filter((part): part is SQL => Boolean(part));

  if (!parts.length) return undefined;

  const separator = ruleset.operator === 'or' ? sql` OR ` : sql` AND `;

  return parts.length === 1 ? parts[0] : sql`(${sql.join(parts, separator)})`;
}
