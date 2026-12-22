import { FunctionComponent } from 'react';
import { Combobox, Pill, PillsInput, Select, useCombobox } from '@mantine/core';

import type { EditorProps } from '@/renderer/components/fields/controls';

import { filterOptions, useColumnOptions } from './options';

type Props = Pick<EditorProps, 'columns'> & {
  value?: string;
  error?: string | boolean;
  placeholder?: string;
  className?: string;
  onChange: (value: string) => void;
};

/** One of the row's inputs, picked whole rather than written into text. */
export const ColumnSelect: FunctionComponent<Props> = ({
  columns,
  value,
  error,
  placeholder = 'Select a column',
  className = 'flex-1',
  onChange
}) => {
  const groups = useColumnOptions(columns);

  return (
    <Select
      className={className}
      placeholder={placeholder}
      searchable
      clearable
      error={error}
      data={groups}
      value={value || null}
      onChange={(selection) => onChange(selection ?? '')}
    />
  );
};

export const ColumnInput: FunctionComponent<Props> = ({
  columns,
  value = '',
  error,
  placeholder = 'Type or select a column',
  className = 'flex-1',
  onChange
}) => {
  const groups = useColumnOptions(columns);
  const combobox = useCombobox({
    onDropdownClose: () => combobox.resetSelectedOption()
  });

  const match = groups
    .flatMap(({ items }) => items)
    .find((item) => item.value === value);
  const results = filterOptions(groups, match ? '' : value);

  return (
    <Combobox
      store={combobox}
      onOptionSubmit={(option) => {
        onChange(option);
        combobox.closeDropdown();
      }}
    >
      <Combobox.DropdownTarget>
        <PillsInput
          className={className}
          error={error}
          rightSection={
            value ? (
              <Combobox.ClearButton onClear={() => onChange('')} />
            ) : (
              <Combobox.Chevron />
            )
          }
          rightSectionPointerEvents={value ? 'all' : 'none'}
          onClick={() => combobox.openDropdown()}
        >
          <Pill.Group className='flex-nowrap'>
            {match && (
              <Pill
                className='min-w-0 flex-initial'
                withRemoveButton
                onRemove={() => onChange('')}
              >
                {match.label}
              </Pill>
            )}
            <Combobox.EventsTarget>
              <PillsInput.Field
                type={match ? 'hidden' : 'visible'}
                className='min-w-0'
                placeholder={placeholder}
                maxLength={2000}
                value={match ? '' : value}
                onChange={(e) => {
                  onChange(e.currentTarget.value);
                  combobox.openDropdown();
                  combobox.updateSelectedOptionIndex();
                }}
                onKeyDown={(e) => {
                  if (match && e.key === 'Backspace') onChange('');
                }}
                onFocus={() => combobox.openDropdown()}
                onBlur={() => combobox.closeDropdown()}
              />
            </Combobox.EventsTarget>
          </Pill.Group>
        </PillsInput>
      </Combobox.DropdownTarget>
      <Combobox.Dropdown hidden={!results.length}>
        <Combobox.Options mah={250} className='overflow-y-auto'>
          {results.map(({ group, items }) => (
            <Combobox.Group key={group} label={group}>
              {items.map((item) => (
                <Combobox.Option key={item.value} value={item.value}>
                  {item.label}
                </Combobox.Option>
              ))}
            </Combobox.Group>
          ))}
        </Combobox.Options>
      </Combobox.Dropdown>
    </Combobox>
  );
};
