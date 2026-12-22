import { z } from 'zod';

const operators = [
  'exact',
  'contains',
  'starts',
  'ends',
  'not_exact',
  'not_contains',
  'not_starts',
  'not_ends',
  'gt',
  'gte',
  'lt',
  'lte',
  'empty',
  'not_empty'
] as const;

export type Operator = (typeof operators)[number];

const joins = ['and', 'or'] as const;

type Join = (typeof joins)[number];

const operatorsUnary = new Set<Operator>(['empty', 'not_empty']);

export const operatorsNumber = new Set<Operator>(['gt', 'gte', 'lt', 'lte']);

const clause = z.object({
  member: z.string().min(1),
  operator: z.enum(operators),
  target: z.union([z.string(), z.number(), z.array(z.string())]).optional()
});

export type Rule = z.infer<typeof clause>;

const rule = clause.refine(
  ({ operator, target }) => target != null || operatorsUnary.has(operator),
  { path: ['target'], message: 'needed by this operator' }
);

export type Ruleset = {
  operator: Join;
  rules: (Rule | Ruleset)[];
};

const term: z.ZodTypeAny = z.lazy(() =>
  clause
    .partial()
    .extend({
      operator: z.enum([...operators, ...joins]),
      rules: z.array(term).optional()
    })
    .superRefine(({ member, operator, target, rules }, ctx) => {
      const issue = (path: string, message: string) =>
        ctx.addIssue({ code: 'custom', path: [path], message });

      if (joins.includes(operator as Join)) {
        if (!rules?.length) issue('rules', 'needed by this operator');
        if (member) issue('member', 'not read by a group');

        return;
      }

      if (!member) issue('member', 'required');

      if (target == null && !operatorsUnary.has(operator as Operator))
        issue('target', 'needed by this operator');
    })
);

export const ruleset = z.object({
  operator: z.enum(joins),
  rules: z.array(term)
});

export const rules = ruleset.extend({ rules: z.array(rule) });

export type Rules = Pick<Ruleset, 'operator'> & { rules: Rule[] };

export const flattenRules = (ruleset?: Ruleset): Rule[] =>
  (ruleset?.rules ?? []).flatMap((term) =>
    'rules' in term ? flattenRules(term) : [term]
  );

export const members = (ruleset?: Ruleset): string[] =>
  flattenRules(ruleset).map(({ member }) => member);
