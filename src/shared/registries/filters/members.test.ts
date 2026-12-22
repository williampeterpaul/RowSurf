import { describe, it, expect } from 'vitest';

import type { Rule } from '@/shared/rules/match';

import { members, type Member } from './members';

describe('operators', () => {
  it('offers a select everything a text takes, since its values are text', () => {
    expect([...members.operators.select].sort()).toEqual(
      [...members.operators.text].sort()
    );
  });
});

describe('phrase', () => {
  const list: Member[] = [
    {
      member: 'country',
      label: 'Country',
      group: 'Person',
      control: 'select',
      options: [{ value: 'GB', label: 'United Kingdom' }]
    }
  ];

  it('says a member by its label, and a value by its option', () => {
    expect(
      members.phrase(
        { member: 'country', operator: 'not_exact', target: ['GB', 'XX'] },
        list
      )
    ).toBe('Country is not United Kingdom or "XX"');
  });

  it('says a member it has no label for as it is, and nothing after an operator that takes no value', () => {
    expect(
      members.phrase(
        { member: 'headline', operator: 'contains', target: ['vp', 'head of'] },
        list
      )
    ).toBe('headline contains "vp" or "head of"');
    expect(
      members.phrase({ member: 'headline', operator: 'not_empty' }, list)
    ).toBe('headline is not empty');
  });

  it('says a number as it is', () => {
    expect(
      members.phrase({ member: 'score', operator: 'gte', target: 75 }, list)
    ).toBe('score ≥ 75');
  });
});

describe('validate', () => {
  const filters: Member[] = [
    { member: 'headline', label: 'Headline', group: 'Person', control: 'text' },
    {
      member: 'followers',
      label: 'Followers',
      group: 'Person',
      control: 'number'
    },
    {
      member: 'country',
      label: 'Country',
      group: 'Person',
      control: 'select',
      options: [{ value: 'GB', label: 'UK' }]
    }
  ];

  const and = (...rules: Rule[]) =>
    members.validate(filters, { rules: { operator: 'and', rules } });

  it('finds nothing wrong with rules filter_list lists', () => {
    expect(
      and(
        { member: 'headline', operator: 'contains', target: ['founder'] },
        { member: 'followers', operator: 'gte', target: 500 },
        { member: 'country', operator: 'exact', target: ['GB'] }
      )
    ).toEqual([]);
  });

  it('names a member it does not list, and a sort by one', () => {
    expect(and({ member: 'seniorty', operator: 'empty' })).toEqual([
      'seniorty is not a member'
    ]);
    expect(members.validate(filters, { sort: 'field.x' })).toEqual([
      'field.x is not a member'
    ]);
  });

  it("names an operator the member's control does not take", () => {
    expect(
      and({ member: 'followers', operator: 'contains', target: ['5'] })
    ).toEqual(['followers takes gte, lte, gt, lt, empty, not_empty']);
  });

  it('names a comparison without a number', () => {
    expect(
      and({ member: 'followers', operator: 'gt', target: ['many'] })
    ).toEqual(['followers gt takes a number']);
  });

  it('names a value a select member does not have', () => {
    expect(
      and({ member: 'country', operator: 'exact', target: ['GB', 'UK'] })
    ).toEqual(['country has no value UK']);
  });
});
