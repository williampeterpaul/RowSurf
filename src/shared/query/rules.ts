import { z } from 'zod';

import {
  operatorsNumber,
  rules,
  type Operator,
  type Rules
} from '@/shared/rules/match';

const encode = (value: string | number) =>
  String(value).replace(/[%:;,]/g, encodeURIComponent);

const write = ({ operator, rules }: Rules): string =>
  [
    ...(operator === 'or' && rules.length ? ['or'] : []),
    ...rules.map(({ member, operator, target }) =>
      [
        encode(member),
        operator,
        ...(target == null ? [] : [[target].flat().map(encode).join(',')])
      ].join(':')
    )
  ].join(';');

const codec = z.codec(z.string(), rules, {
  decode: (value, payload) => {
    try {
      const parts = value.split(';');
      const isJoin = parts[0] === 'and' || parts[0] === 'or';

      return {
        operator: isJoin ? parts[0] : 'and',
        rules: (isJoin ? parts.slice(1) : parts).map((term) => {
          const [member, operator, targets] = term.split(':');

          return {
            member: decodeURIComponent(member),
            operator,
            ...(targets && {
              target: operatorsNumber.has(operator as Operator)
                ? Number(decodeURIComponent(targets))
                : targets.split(',').map(decodeURIComponent)
            })
          };
        })
      } as z.input<typeof rules>;
    } catch {
      payload.issues.push({
        code: 'custom',
        message: 'not rules',
        input: value
      });
      return z.NEVER;
    }
  },
  encode: write
});

const parse = (value: string): Rules => {
  const result = codec.safeParse(value);

  return result.success ? result.data : { operator: 'and', rules: [] };
};

export const rulesQuery = { write, codec, parse };
