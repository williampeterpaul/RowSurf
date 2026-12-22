import { FunctionComponent } from 'react';
import { TextInput, type TextInputProps } from '@mantine/core';

type Props = Omit<TextInputProps, 'value'> & {
  value: string;
  onSave: (value: string) => void;
};

/** A name edited in place: Enter or leaving it saves, Escape puts it back, and it's never left empty. */
const NameInput: FunctionComponent<Props> = ({
  value,
  onSave,
  onBlur,
  ...props
}) => (
  <TextInput
    key={value}
    defaultValue={value}
    aria-label='Name'
    // Escape leaves the name, not the modal it's in.
    data-mantine-stop-propagation
    onFocus={(e) => e.currentTarget.select()}
    onBlur={(e) => {
      const name = e.currentTarget.value.trim() || value;
      e.currentTarget.value = name;
      if (name !== value) onSave(name);
      onBlur?.(e);
    }}
    onKeyDown={(e) => {
      if (e.key === 'Escape') e.currentTarget.value = value;
      if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur();
    }}
    {...props}
  />
);

export default NameInput;
