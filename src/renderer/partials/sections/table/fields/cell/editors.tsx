import { useEffect, useState } from 'react';
import { Select } from '@mantine/core';
import {
  TextCellEntry,
  type ProvideEditorComponent
} from '@glideapps/glide-data-grid';

import { prompt } from '@/shared/fields/prompt';

import type { Cell } from './types';

/** A typed value's editor: its text, or the key typed to open it. Enter saves it where it is, where Glide's would move down. */
export const TextEditor: ProvideEditorComponent<Cell> = ({
  value,
  initialValue,
  isHighlighted,
  validatedSelection,
  onChange,
  onFinishedEditing
}) => {
  useEffect(() => {
    if (initialValue !== undefined)
      onChange({ ...value, data: { ...value.data, input: initialValue } });
  }, []);

  return (
    <TextCellEntry
      altNewline
      highlight={isHighlighted}
      validatedSelection={validatedSelection}
      value={
        value.data.input ?? initialValue ?? prompt.format(value.data.value)
      }
      onChange={(event) =>
        onChange({
          ...value,
          data: { ...value.data, input: event.target.value }
        })
      }
      onKeyDown={(event) => {
        if (event.key !== 'Enter' || event.shiftKey) return;

        event.preventDefault();
        event.stopPropagation();
        onFinishedEditing(value, [0, 0]);
      }}
    />
  );
};

/** A select's editor: its options, filtered by the key typed to open it. */
export const SelectEditor: ProvideEditorComponent<Cell> = ({
  value,
  initialValue,
  onFinishedEditing
}) => {
  const defaultValue =
    value.data.value == null ? null : String(value.data.value);
  const [search, setSearch] = useState(initialValue ?? defaultValue ?? '');

  const finish = (option: string | null) =>
    onFinishedEditing({ ...value, data: { ...value.data, value: option } });

  return (
    <Select
      variant='unstyled'
      my='auto'
      px={8}
      autoFocus
      searchable
      clearable
      defaultDropdownOpened
      data={value.data.options}
      defaultValue={defaultValue}
      searchValue={search}
      onSearchChange={setSearch}
      // In a portal, as the editor would clip it, with Glide's name for what's part of an editor, so a click there doesn't close it.
      comboboxProps={{ withinPortal: true }}
      classNames={{ dropdown: 'click-outside-ignore' }}
      // Not onChange, which says nothing when the current value is picked again.
      onOptionSubmit={finish}
      onClear={() => finish(null)}
    />
  );
};
