import { FunctionComponent, useState } from 'react';
import {
  ActionIcon,
  Box,
  Group,
  Select,
  Stack,
  Text,
  TextInput
} from '@mantine/core';
import { IconTrash } from '@tabler/icons-react';

import type { Operator, Rule, Rules } from '@/shared/rules/match';
import { labels } from '@/shared/rules/stringify';
import {
  members as filterMembers,
  type Member
} from '@/shared/registries/filters/members';

import { Value, kind } from './controls';

type Row = Partial<Rule> & { key: string };

const isComplete = (row: Row): row is Row & Rule =>
  !!row.member &&
  !!row.operator &&
  (row.operator === 'empty' ||
    row.operator === 'not_empty' ||
    (Array.isArray(row.target)
      ? row.target.length > 0
      : row.target != null && row.target !== ''));

const Where: FunctionComponent<{
  members: Member[];
  rules: Rules;
  onChange: (rules: Rules) => void;
}> = ({ members, rules, onChange }) => {
  const [rows, setRows] = useState<Row[]>(() => [
    ...rules.rules.map((rule) => ({ ...rule, key: crypto.randomUUID() })),
    { key: crypto.randomUUID() }
  ]);
  const [operator, setOperator] = useState(rules.operator);

  const data = members.map(({ member, label }) => ({ value: member, label }));

  const change = (items: Row[], value: Rules['operator']) => {
    setRows(
      items.at(-1)?.member ? [...items, { key: crypto.randomUUID() }] : items
    );
    setOperator(value);
    onChange({
      operator: value,
      rules: items
        .filter(isComplete)
        .map(({ member, operator, target }) => ({ member, operator, target }))
    });
  };

  const set = (key: string, patch: Partial<Rule>) =>
    change(
      rows.map((row) => (row.key === key ? { ...row, ...patch } : row)),
      operator
    );

  return (
    <Stack gap='xs'>
      {rows.map((row, i) => {
        const member = members.find(({ member }) => member === row.member);

        return (
          <Group key={row.key} gap='xs' wrap='nowrap' align='flex-start'>
            <Box w={72} className='shrink-0'>
              {i > 0 ? (
                <Select
                  data={[
                    { value: 'and', label: 'And' },
                    { value: 'or', label: 'Or' }
                  ]}
                  value={operator}
                  onChange={(value) => change(rows, value as Rules['operator'])}
                  aria-label='Join'
                />
              ) : (
                <Text c='dimmed' ta='center' lh='26px'>
                  Where
                </Text>
              )}
            </Box>
            <Select
              w={200}
              className='shrink-0'
              placeholder='Select column'
              data={data}
              value={row.member ?? null}
              onChange={(value) => {
                const entry = members.find(({ member }) => member === value);

                if (entry) {
                  const list = filterMembers.operators[entry.control];

                  set(row.key, {
                    member: entry.member,
                    operator:
                      row.operator && list.includes(row.operator)
                        ? row.operator
                        : list[0],
                    target: undefined
                  });
                }
              }}
              searchable
              maxDropdownHeight={550}
              aria-label='Column'
            />
            <Select
              w={170}
              className='shrink-0'
              data={(member ? filterMembers.operators[member.control] : []).map(
                (entry) => ({ value: entry, label: labels[entry] })
              )}
              value={row.operator ?? null}
              onChange={(value) => {
                if (!member || !value) return;

                const entry = value as Operator;

                set(row.key, {
                  operator: entry,
                  target:
                    row.operator &&
                    kind(member, row.operator) === kind(member, entry)
                      ? row.target
                      : undefined
                });
              }}
              disabled={!member}
              aria-label='Operator'
            />
            <Box flex={1} miw={0}>
              {member && row.operator ? (
                <Value
                  member={member}
                  operator={row.operator}
                  target={row.target}
                  onChange={(target) => set(row.key, { target })}
                />
              ) : (
                <TextInput disabled />
              )}
            </Box>
            <ActionIcon
              size='sm'
              mt={2}
              disabled={!row.member}
              onClick={() =>
                change(
                  rows.filter(({ key }) => key !== row.key),
                  operator
                )
              }
              aria-label='Remove filter'
            >
              <IconTrash size={14} />
            </ActionIcon>
          </Group>
        );
      })}
    </Stack>
  );
};

export default Where;
