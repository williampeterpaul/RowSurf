import { FunctionComponent, useContext, useState } from 'react';
import {
  Button,
  Group,
  NumberInput,
  Popover,
  Select,
  Stack,
  TextInput
} from '@mantine/core';
import { IconPencil } from '@tabler/icons-react';

import type { Value } from '@/shared/entities/cell';
import type Field from '@/shared/entities/field';
import ToolbarButton from '@/renderer/components/toolbar-button';
import { FieldsContext } from '@/renderer/context/fields';
import { types } from '@/shared/fields/types';

type InputProps = {
  field: Field;
  value: Value;
  onChange: (value: Value) => void;
};

const inputs: Partial<Record<Field['control'], FunctionComponent<InputProps>>> =
  {
    text: ({ field, value, onChange }) => (
      <TextInput
        placeholder='Value'
        aria-label={field.name}
        value={String(value ?? '')}
        onChange={(e) => onChange(e.currentTarget.value)}
      />
    ),
    number: ({ field, value, onChange }) => (
      <NumberInput
        placeholder='Value'
        aria-label={field.name}
        value={String(value ?? '')}
        onChange={(input) => onChange(String(input))}
      />
    ),
    boolean: ({ field, value, onChange }) => (
      <Select
        clearable
        placeholder='Value'
        aria-label={field.name}
        data={['Yes', 'No']}
        value={value == null ? null : value ? 'Yes' : 'No'}
        onChange={(input) => onChange(input == null ? null : input === 'Yes')}
      />
    ),
    select: ({ field, value, onChange }) => (
      <Select
        clearable
        placeholder='Value'
        aria-label={field.name}
        data={(field.metadata.options as string[] | undefined) ?? []}
        value={value == null ? null : String(value)}
        onChange={onChange}
      />
    )
  };

export const FillColumn: FunctionComponent<{ items: string[] }> = ({
  items
}) => {
  const fields = useContext(FieldsContext);

  const [open, setOpen] = useState(false);
  const [column, setColumn] = useState<string | null>(null);
  const [value, setValue] = useState<Value>(null);

  const columns = fields.list.filter(
    ({ type, control }) => types[type].editable && inputs[control]
  );
  const field = columns.find(({ id }) => id === column) ?? columns[0];
  const Input = field && inputs[field.control];

  if (!field) return null;

  return (
    <Popover opened={open} onChange={setOpen} position='top' width={280}>
      <Popover.Target>
        <ToolbarButton
          leftSection={<IconPencil size={14} />}
          onClick={() => setOpen((o) => !o)}
        >
          Fill column
        </ToolbarButton>
      </Popover.Target>
      <Popover.Dropdown p={0}>
        <Stack gap='xs' p='sm'>
          <Select
            aria-label='Column'
            data={columns.map(({ id, name }) => ({ value: id, label: name }))}
            value={field.id}
            onChange={(input) => {
              setColumn(input);
              setValue(null);
            }}
          />
          {Input && <Input field={field} value={value} onChange={setValue} />}
        </Stack>
        <Group
          justify='flex-end'
          gap='xs'
          p='xs'
          className='border-t border-border'
        >
          <Button variant='default' onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button
            onClick={() => {
              setOpen(false);
              fields.set(field.id, items, value);
            }}
          >
            Save
          </Button>
        </Group>
      </Popover.Dropdown>
    </Popover>
  );
};
