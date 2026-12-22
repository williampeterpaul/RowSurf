import { FunctionComponent, ReactNode } from 'react';
import { ActionIcon, Group, Stack, TextInput } from '@mantine/core';
import { IconX } from '@tabler/icons-react';

import type { EditorProps } from '@/renderer/components/fields/controls';
import type { Pair } from '@/shared/actions/shared';
import { token } from '@/shared/fields/prompt';

import { ColumnInput } from '../column';

type PairsProps = {
  pairs: Pair[];
  placeholder?: string;
  keyError: (index: number, last: boolean) => string | boolean | undefined;
  renderValue: (
    value: string,
    index: number,
    last: boolean,
    onChange: (value: string) => void
  ) => ReactNode;
  onChange: (pairs: Pair[]) => void;
};

/** A key to each value, always with one empty row last; typing into it makes it a row of its own. */
const Pairs: FunctionComponent<PairsProps> = ({
  pairs,
  placeholder = 'Key',
  keyError,
  renderValue,
  onChange
}) => {
  const rows = [...pairs, { key: '', value: '' }];

  const update = (entries: Pair[]) => {
    const items = [...entries];
    while (items.length && !items.at(-1)?.key && !items.at(-1)?.value)
      items.pop();

    onChange(items);
  };

  const edit = (i: number, patch: Partial<Pair>) =>
    update(rows.map((pair, n) => (n === i ? { ...pair, ...patch } : pair)));

  return (
    <Stack gap={4}>
      {rows.map(({ key, value }, i) => {
        const last = i === pairs.length;

        return (
          <Group key={i} gap={4} wrap='nowrap' align='flex-start'>
            <TextInput
              w={110}
              placeholder={placeholder}
              maxLength={100}
              value={key}
              error={keyError(i, last)}
              onChange={(e) => edit(i, { key: e.currentTarget.value })}
            />
            {renderValue(value, i, last, (text) => edit(i, { value: text }))}
            <ActionIcon
              size='sm'
              mt={2}
              disabled={last}
              aria-label='Remove'
              onClick={() => update(pairs.filter((_, n) => n !== i))}
            >
              <IconX size={14} />
            </ActionIcon>
          </Group>
        );
      })}
    </Stack>
  );
};

export const ColumnPairs: FunctionComponent<
  Pick<EditorProps, 'columns'> & {
    pairs: Pair[];
    errors: Record<string, string>;
    /** Where these pairs start in the content, to find their errors. */
    offset?: number;
    placeholder?: string;
    /** Marks the empty row, for content that needs one more key. */
    invalid?: boolean;
    onChange: (pairs: Pair[]) => void;
  }
> = ({
  columns,
  pairs,
  errors,
  offset = 0,
  placeholder,
  invalid,
  onChange
}) => (
  <Pairs
    pairs={pairs}
    placeholder={placeholder}
    keyError={(i, last) =>
      errors[`content.${offset + i}.key`] ?? (invalid && last)
    }
    renderValue={(value, i, last, onValue) => (
      <ColumnInput
        columns={columns}
        value={value}
        error={errors[`content.${offset + i}.value`] ?? (invalid && last)}
        onChange={onValue}
      />
    )}
    onChange={onChange}
  />
);

export const TextPairs: FunctionComponent<{
  pairs: Pair[];
  errors: Record<string, string>;
  /** Where these pairs sit in the settings, to find their errors. */
  path: string;
  placeholder?: string;
  onChange: (pairs: Pair[]) => void;
}> = ({ pairs, errors, path, placeholder, onChange }) => (
  <Pairs
    pairs={pairs}
    placeholder={placeholder}
    keyError={(i) => errors[`${path}.${i}.key`]}
    renderValue={(value, i, _last, onValue) => (
      <TextInput
        className='flex-1'
        placeholder='Value'
        maxLength={2000}
        value={value}
        error={errors[`${path}.${i}.value`]}
        onChange={(e) => onValue(e.currentTarget.value)}
      />
    )}
    onChange={onChange}
  />
);

export const presetPairs = (
  preset: readonly { key: string; label: string }[],
  columns: EditorProps['columns']
): Pair[] =>
  preset.map(({ key, label }) => {
    const column = columns.find(
      ({ name, control }) =>
        control === 'text' && name.toLowerCase().includes(label.toLowerCase())
    );

    return { key, value: column ? token.field(column.id) : '' };
  });
