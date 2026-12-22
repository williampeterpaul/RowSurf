import { describe, it, expect } from 'vitest';

import { members, ruleset } from './match';

const set = (rules: any[], operator: 'and' | 'or' = 'and') =>
  ({ operator, rules } as any);

describe('ruleset', () => {
  it('accepts a rule the engine can act on', () => {
    expect(
      ruleset.safeParse(set([{ member: 'b.count', operator: 'gt', target: 1 }]))
        .success
    ).toBe(true);
  });

  it('accepts an operator that asks about presence alone', () => {
    expect(
      ruleset.safeParse(set([{ member: 'b.count', operator: 'empty' }])).success
    ).toBe(true);
  });

  it('refuses what the engine would quietly ignore', () => {
    // Each of these matches as though it were not there, which is right while
    // somebody is still typing and wrong once a graph is submitted on it.
    const bad = [
      set([{ operator: 'gt', target: 1 }]),
      set([{ member: 'b.count', operator: 'roughly', target: 1 }]),
      set([{ member: 'b.count', operator: 'gt' }]),
      { operator: 'either', rules: [] }
    ];

    for (const one of bad) expect(ruleset.safeParse(one).success).toBe(false);
  });

  it('accepts a group where a rule could go', () => {
    expect(
      ruleset.safeParse(
        set([
          { member: 'a', operator: 'empty' },
          set([{ member: 'b.count', operator: 'gt', target: 1 }], 'or')
        ])
      ).success
    ).toBe(true);
  });

  it('refuses a group that says nothing', () => {
    // Empty at the top is how a caller says there is no rule at all. A group of
    // nothing says a thing and then says nothing, which is only ever a mistake.
    expect(ruleset.safeParse(set([set([], 'or')])).success).toBe(false);
    expect(ruleset.safeParse(set([{ operator: 'or' }])).success).toBe(false);
  });

  it('refuses a group written as though it were a rule', () => {
    expect(
      ruleset.safeParse(
        set([
          {
            member: 'a',
            operator: 'or',
            rules: [{ member: 'b', operator: 'empty' }]
          }
        ])
      ).success
    ).toBe(false);
  });

  it('says where a mistake is, however deep it is', () => {
    // What a union of rule and group would cost: it reports everything inside it as
    // one issue at the group's own path, so a caller turning an issue into a sentence
    // could say neither which term is wrong nor why.
    const issue = (value: any) => {
      const first = ruleset.safeParse(value).error?.issues[0];

      return `${first?.path.join('.')}: ${first?.message}`;
    };

    expect(issue(set([set([{ member: 'a', operator: 'gt' }], 'or')]))).toBe(
      'rules.0.rules.0.target: needed by this operator'
    );

    expect(
      issue(set([set([{ member: 'a', operator: 'roughly', target: 1 }], 'or')]))
    ).toContain('rules.0.rules.0.operator: Invalid option');

    expect(issue(set([set([{ operator: 'empty' }], 'or')]))).toBe(
      'rules.0.rules.0.member: required'
    );
  });
});

describe('members', () => {
  it('reads every member a ruleset names, however deep', () => {
    expect(
      members(
        set([
          { member: 'a', operator: 'empty' },
          set(
            [
              { member: 'b.count', operator: 'gt', target: 1 },
              set([{ member: 'c.deep.text', operator: 'empty' }], 'and')
            ],
            'or'
          )
        ])
      )
    ).toEqual(['a', 'b.count', 'c.deep.text']);
  });

  it('reads nothing out of nothing', () => {
    // So a caller can ask what a guard depends on without asking whether there is one.
    expect(members(undefined)).toEqual([]);
    expect(members(set([]))).toEqual([]);
  });
});
