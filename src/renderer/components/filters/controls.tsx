import { FunctionComponent, useEffect, useState } from 'react';
import { MultiSelect, NumberInput, TagsInput } from '@mantine/core';
import { useDebouncedValue } from '@mantine/hooks';

import type { Operator, Rule } from '@/shared/rules/match';
import type { Member } from '@/shared/registries/filters/members';

export const kind = (
  member: Member,
  operator: Operator
): 'none' | 'number' | 'options' | 'terms' =>
  operator === 'empty' || operator === 'not_empty'
    ? 'none'
    : member.control === 'number'
    ? 'number'
    : member.options && (operator === 'exact' || operator === 'not_exact')
    ? 'options'
    : 'terms';

const NumberValue: FunctionComponent<{
  target: Rule['target'];
  onChange: (target: Rule['target']) => void;
}> = ({ target, onChange }) => {
  const [input, setInput] = useState(target == null ? '' : String(target));
  const [text] = useDebouncedValue(input, 300);

  const value = target == null ? '' : String(target);

  useEffect(() => setInput(value), [value]);

  useEffect(() => {
    if (text !== value) onChange(text === '' ? undefined : Number(text));
  }, [text]);

  return (
    <NumberInput
      placeholder='Value'
      value={input}
      onChange={(entry) => setInput(String(entry))}
    />
  );
};

export const Value: FunctionComponent<{
  member: Member;
  operator: Operator;
  target: Rule['target'];
  onChange: (target: Rule['target']) => void;
}> = ({ member, operator, target, onChange }) => {
  const values = (
    target == null ? [] : Array.isArray(target) ? target : [target]
  ).map(String);

  switch (kind(member, operator)) {
    case 'none':
      return null;
    case 'number':
      return <NumberValue target={target} onChange={onChange} />;
    case 'options':
      return (
        <MultiSelect
          placeholder={values.length ? undefined : 'Pick values'}
          data={member.options}
          value={values}
          onChange={onChange}
          searchable
        />
      );
    case 'terms':
      return (
        <TagsInput
          placeholder={values.length ? undefined : 'Type, then press Enter'}
          value={values}
          onChange={onChange}
        />
      );
  }
};
