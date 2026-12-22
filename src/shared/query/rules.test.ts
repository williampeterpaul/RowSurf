import { describe, it, expect } from 'vitest';

import type { Rules } from '@/shared/rules/match';

import { rulesQuery } from './rules';

const set: Rules = {
  operator: 'and',
  rules: [
    { member: 'headline', operator: 'contains', target: ['vp', 'head of'] },
    { member: 'score', operator: 'gte', target: 51 },
    { member: 'domain', operator: 'not_empty' }
  ]
};

describe('write', () => {
  it('writes nothing for no rules, and each rule by its member, operator and target alone', () => {
    expect(rulesQuery.write({ operator: 'or', rules: [] })).toBe('');
    expect(
      rulesQuery.write({
        operator: 'and',
        rules: [{ operator: 'empty', member: 'headline', key: 'x' } as any]
      })
    ).toBe('headline:empty');
  });

  it('writes each rule as member, operator and targets, an or join first, and the separators inside a value escaped', () => {
    expect(
      rulesQuery.write({
        operator: 'or',
        rules: [
          {
            member: 'headline',
            operator: 'contains',
            target: ['vp', 'a:b;c,d%']
          },
          { member: 'score', operator: 'gte', target: 75 }
        ]
      })
    ).toBe('or;headline:contains:vp,a%3Ab%3Bc%2Cd%25;score:gte:75');
  });
});

describe('parse', () => {
  it('reads what write wrote', () => {
    expect(rulesQuery.parse(rulesQuery.write(set))).toEqual(set);
  });

  it('reads nothing out of what is not rules, rather than refusing it', () => {
    expect(rulesQuery.parse('')).toEqual({ operator: 'and', rules: [] });
    expect(rulesQuery.parse('{')).toEqual({ operator: 'and', rules: [] });
  });
});
