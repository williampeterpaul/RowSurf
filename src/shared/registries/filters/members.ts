import {
  flattenRules,
  operatorsNumber,
  type Operator,
  type Rule,
  type Ruleset
} from '@/shared/rules/match';
import { labels } from '@/shared/rules/stringify';

export type Option = { value: string; label: string };

export type Member = {
  member: string;
  label: string;
  group: string;
  control: 'text' | 'number' | 'select' | 'set';
  options?: Option[];
};

const operators: Record<Member['control'], Operator[]> = {
  select: [
    'exact',
    'not_exact',
    'contains',
    'not_contains',
    'starts',
    'ends',
    'empty',
    'not_empty'
  ],
  set: ['exact', 'not_exact', 'empty', 'not_empty'],
  text: [
    'contains',
    'not_contains',
    'exact',
    'not_exact',
    'starts',
    'ends',
    'empty',
    'not_empty'
  ],
  number: ['gte', 'lte', 'gt', 'lt', 'empty', 'not_empty']
};

const phrase = (rule: Rule, list: Member[]): string => {
  const member = list.find(({ member }) => member === rule.member);
  const items = member?.options ?? [];
  const values = [rule.target]
    .flat()
    .flatMap((target) =>
      target == null
        ? []
        : [
            items.find(({ value }) => value === String(target))?.label ??
              (typeof target === 'number' ? String(target) : `"${target}"`)
          ]
    );

  return [
    member?.label ?? rule.member,
    labels[rule.operator],
    values.join(' or ')
  ]
    .filter(Boolean)
    .join(' ');
};

const validate = (
  filters: Member[],
  { rules, sort }: { rules?: Ruleset; sort?: string }
): string[] => {
  const byMember = new Map(filters.map((filter) => [filter.member, filter]));
  const list = flattenRules(rules);

  return [
    ...[
      ...new Set([...list.map(({ member }) => member), ...(sort ? [sort] : [])])
    ]
      .filter((member) => !byMember.has(member))
      .map((member) => `${member} is not a member`),
    ...list.flatMap(({ member, operator, target }) => {
      const filter = byMember.get(member);

      if (!filter) return [];

      const values = (filter.options ?? []).map(({ value }) => value);

      return [
        ...(operators[filter.control].includes(operator)
          ? []
          : [`${member} takes ${operators[filter.control].join(', ')}`]),
        ...(operatorsNumber.has(operator) && typeof target !== 'number'
          ? [`${member} ${operator} takes a number`]
          : []),
        ...((operator === 'exact' || operator === 'not_exact') && values.length
          ? [target]
              .flat()
              .filter((value) => !values.includes(String(value)))
              .map((value) => `${member} has no value ${value}`)
          : [])
      ];
    })
  ];
};

const membership = (tables: Option[]): Member => ({
  member: 'tables',
  label: 'Table',
  group: 'Workspace',
  control: 'set',
  options: tables
});

export const members = { operators, phrase, validate, membership };
