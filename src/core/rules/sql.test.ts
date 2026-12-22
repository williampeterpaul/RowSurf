import { SQLiteSyncDialect } from 'drizzle-orm/sqlite-core';
import { describe, it, expect } from 'vitest';

import { where, type ColumnMap } from './sql';
import type { Ruleset } from '@/shared/rules/match';

const dialect = new SQLiteSyncDialect();

const render = (ruleset: Ruleset, map: ColumnMap = columns) => {
  const clause = where(ruleset, map);

  if (!clause) return undefined;

  const { sql, params } = dialect.sqlToQuery(clause);

  return { sql, params };
};

// What a member is a column of, which only the caller filtering the table knows.
const columns: ColumnMap = {
  name: 'session.name',
  score: { number: 'session.score' },
  type: 'session.type'
};

describe('where', () => {
  it('ANDs functional rules into one bracketed clause', () => {
    const result = render({
      operator: 'and',
      rules: [
        { member: 'type', operator: 'exact', target: 'inbound' },
        { member: 'score', operator: 'gte', target: '50' }
      ]
    });

    expect(result).toEqual({
      sql: '(session.type = ? COLLATE NOCASE AND session.score >= ?)',
      params: ['inbound', 50]
    });
  });

  it('ORs when the ruleset operator is or', () => {
    const result = render({
      operator: 'or',
      rules: [
        { member: 'type', operator: 'exact', target: 'inbound' },
        { member: 'type', operator: 'exact', target: 'outbound' }
      ]
    });

    expect(result?.sql).toBe(
      '(session.type = ? COLLATE NOCASE OR session.type = ? COLLATE NOCASE)'
    );
  });

  it('emits a single leaf without wrapping brackets', () => {
    const result = render({
      operator: 'and',
      rules: [{ member: 'type', operator: 'exact', target: 'inbound' }]
    });

    expect(result?.sql).toBe('session.type = ? COLLATE NOCASE');
  });

  it('keeps the rules it can express and drops the rest', () => {
    const result = render({
      operator: 'and',
      rules: [
        { member: 'summary', operator: 'exact', target: 'churn risk' },
        { member: 'type', operator: 'exact', target: 'inbound' }
      ]
    });

    expect(result).toEqual({
      sql: 'session.type = ? COLLATE NOCASE',
      params: ['inbound']
    });
  });

  it('brackets a nested ruleset so the joins cannot bleed', () => {
    const result = render({
      operator: 'and',
      rules: [
        { member: 'type', operator: 'exact', target: 'inbound' },
        {
          operator: 'or',
          rules: [
            { member: 'score', operator: 'gte', target: '50' },
            { member: 'name', operator: 'contains', target: 'acme' }
          ]
        }
      ]
    });

    expect(result).toEqual({
      sql: '(session.type = ? COLLATE NOCASE AND (session.score >= ? OR (session.name LIKE ?)))',
      params: ['inbound', 50, '%acme%']
    });
  });

  it('drops a group it cannot express any of', () => {
    const result = render({
      operator: 'and',
      rules: [
        { member: 'type', operator: 'exact', target: 'inbound' },
        {
          operator: 'or',
          rules: [{ member: 'summary', operator: 'exact', target: 'x' }]
        }
      ]
    });

    expect(result?.sql).toBe('session.type = ? COLLATE NOCASE');
  });

  it('keeps a row with no value under a negation, as holding none of it', () => {
    const result = render({
      operator: 'and',
      rules: [
        { member: 'name', operator: 'not_contains', target: ['acme', 'corp'] }
      ]
    });

    expect(result).toEqual({
      sql: '(session.name IS NULL OR NOT ((session.name LIKE ? OR session.name LIKE ?)))',
      params: ['%acme%', '%corp%']
    });
  });

  it('counts no value as empty, and anything else as not', () => {
    const result = render({
      operator: 'or',
      rules: [
        { member: 'name', operator: 'empty' },
        { member: 'type', operator: 'not_empty' }
      ]
    });

    expect(result?.sql).toBe(
      "((session.name IS NULL OR session.name = '') OR NOT (session.type IS NULL OR session.type = ''))"
    );
  });

  it('reads a member held in rows by whether any row holds a value', () => {
    const result = render(
      {
        operator: 'and',
        rules: [
          { member: 'tags', operator: 'exact', target: ['a', 'b'] },
          { member: 'tags', operator: 'not_exact', target: ['c'] },
          { member: 'tags', operator: 'empty' }
        ]
      },
      {
        tags: {
          from: 'tag t',
          where: 't.session = session.id',
          value: 't.name'
        }
      }
    );

    expect(result).toEqual({
      sql: '(EXISTS (SELECT 1 FROM tag t WHERE t.session = session.id AND t.name COLLATE NOCASE IN (?, ?)) AND NOT EXISTS (SELECT 1 FROM tag t WHERE t.session = session.id AND t.name = ? COLLATE NOCASE) AND NOT EXISTS (SELECT 1 FROM tag t WHERE t.session = session.id))',
      params: ['a', 'b', 'c']
    });
  });

  it('returns early on an empty ruleset', () => {
    expect(render({ operator: 'and', rules: [] })).toBeUndefined();
  });

  it('narrows nothing when no rule can be expressed', () => {
    expect(
      render({
        operator: 'and',
        rules: [
          { member: 'summary', operator: 'exact', target: 'x' },
          { member: 'feedback', operator: 'contains', target: 'y' }
        ]
      })
    ).toBeUndefined();
  });
});
