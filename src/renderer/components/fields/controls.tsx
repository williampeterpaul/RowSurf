import { FunctionComponent } from 'react';
import { v7 } from 'uuid';
import {
  ActionIcon,
  Group,
  Input,
  Menu,
  Stack,
  TagsInput,
  Textarea
} from '@mantine/core';
import {
  IconBraces,
  IconCircleChevronDown,
  IconHash,
  IconJson,
  IconLetterCase,
  IconSquareCheck,
  IconX,
  TablerIcon
} from '@tabler/icons-react';

import type Field from '@/shared/entities/field';
import { scalars, type Property } from '@/shared/fields/controls';

/** What an editor for a column's settings is given. */
export type EditorProps<M = Record<string, unknown>> = {
  columns: Field[];
  metadata: Partial<M>;
  errors?: Record<string, string>;
  onChange: (patch: Partial<M>) => void;
};

/** How a control is picked and set up. */
export type ControlUI = {
  label: string;
  icon: TablerIcon;
  Editor?: FunctionComponent<EditorProps>;
};

const PropertiesEditor: FunctionComponent<EditorProps> = ({
  metadata,
  errors,
  onChange,
  ...props
}) => {
  const properties = (metadata.properties as Property[] | undefined) ?? [];
  const rows: Property[] = [
    ...properties,
    { id: v7(), name: '', control: 'text' }
  ];
  const write = (items: Property[]) => {
    while (
      items.length &&
      !items.at(-1)?.name &&
      items.at(-1)?.control === 'text'
    )
      items.pop();

    onChange({ properties: items });
  };

  const edit = (i: number, patch: Partial<Property>) =>
    write(
      rows.map((property, n) =>
        n === i ? { ...property, ...patch } : property
      )
    );

  return (
    <Input.Wrapper label='Properties' error={errors?.properties}>
      <Stack gap={4}>
        {rows.map((property, i) => {
          const last = i === properties.length;
          const { Editor: ControlEditor, icon: ControlIcon } =
            controls[property.control];

          return (
            <Stack key={i} gap={4}>
              <Group gap={4} wrap='nowrap' align='flex-start'>
                <Menu position='bottom-start' withinPortal={false}>
                  <Menu.Target>
                    <ActionIcon variant='default' aria-label='Property type'>
                      <ControlIcon size={14} />
                    </ActionIcon>
                  </Menu.Target>
                  <Menu.Dropdown>
                    {scalars.map((control) => {
                      const { icon: Icon, label } = controls[control];

                      return (
                        <Menu.Item
                          key={control}
                          leftSection={<Icon size={14} />}
                          onClick={() => edit(i, { control })}
                        >
                          {label}
                        </Menu.Item>
                      );
                    })}
                  </Menu.Dropdown>
                </Menu>
                <Textarea
                  flex={1}
                  autosize
                  minRows={1}
                  maxRows={5}
                  placeholder='Total raised'
                  maxLength={60}
                  value={property.name}
                  error={errors?.[`properties.${i}.name`]}
                  onChange={(e) => edit(i, { name: e.currentTarget.value })}
                />
                <ActionIcon
                  size='sm'
                  mt={2}
                  disabled={last}
                  aria-label='Remove'
                  onClick={() => write(properties.filter((_, n) => n !== i))}
                >
                  <IconX size={14} />
                </ActionIcon>
              </Group>
              {ControlEditor && (
                <ControlEditor
                  {...props}
                  metadata={property}
                  errors={
                    errors?.[`properties.${i}.options`]
                      ? { options: errors[`properties.${i}.options`] }
                      : {}
                  }
                  onChange={(patch) => edit(i, patch)}
                />
              )}
            </Stack>
          );
        })}
      </Stack>
    </Input.Wrapper>
  );
};

export const controls: Record<Field['control'], ControlUI> = {
  text: { label: 'Text', icon: IconLetterCase },
  number: { label: 'Number', icon: IconHash },
  boolean: { label: 'Yes or no', icon: IconSquareCheck },
  select: {
    label: 'Select',
    icon: IconCircleChevronDown,
    Editor: ({ metadata, errors, onChange }) => {
      const options = (metadata.options as string[] | undefined) ?? [];

      return (
        <TagsInput
          label='Options'
          error={errors?.options}
          placeholder={options.length ? undefined : 'Good fit'}
          value={options}
          onChange={(options) => onChange({ options })}
        />
      );
    }
  },
  object: { label: 'Properties', icon: IconBraces, Editor: PropertiesEditor },
  json: { label: 'JSON', icon: IconJson }
};
