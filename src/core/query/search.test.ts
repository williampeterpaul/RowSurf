import { sql } from 'drizzle-orm';
import { SQLiteSyncDialect } from 'drizzle-orm/sqlite-core';
import { describe, it, expect } from 'vitest';

import { search } from './search';

const dialect = new SQLiteSyncDialect();

const where = (query: string) => {
  const clause = search.boolean(query, (text) => sql`x LIKE ${text}`);

  if (!clause) return undefined;

  const result = dialect.sqlToQuery(clause);

  return [result.sql, result.params] as const;
};

describe('boolean', () => {
  it('reads text without quotes or operators as one phrase', () => {
    expect(where('  John Smith ')).toEqual(['x LIKE ?', ['john smith']]);
  });

  it('combines quoted phrases as Sales Navigator does', () => {
    expect(where('"EXAMPLE" OR "TEST"')).toEqual([
      '(x LIKE ? OR x LIKE ?)',
      ['example', 'test']
    ]);

    expect(where('"a" AND "b" OR NOT (c OR "d e")')).toEqual([
      '((x LIKE ? AND x LIKE ?) OR NOT COALESCE((x LIKE ? OR x LIKE ?), FALSE))',
      ['a', 'b', 'c', 'd e']
    ]);
  });

  it('reads curly quotes as straight ones', () => {
    expect(where('“a b” OR “c”')).toEqual(where('"a b" OR "c"'));
  });

  it('takes operators only in capitals and as words of their own', () => {
    expect(where('rock or roll ORACLE')?.[1]).toEqual(['rock or roll oracle']);
  });

  it('makes do with half-typed queries', () => {
    expect(where('"a" OR')?.[0]).toBe('x LIKE ?');
    expect(where('"a" AND (NOT')?.[0]).toBe('x LIKE ?');
    expect(where('AND ""')).toBeUndefined();
  });
});
