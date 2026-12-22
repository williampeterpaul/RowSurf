import { FunctionComponent, useContext, useState } from 'react';
import { Button, Group, Menu, Select, Stack, TextInput } from '@mantine/core';
import { getHotkeyHandler } from '@mantine/hooks';
import {
  IconChevronDown,
  IconDeviceFloppy,
  IconPlayerPlay
} from '@tabler/icons-react';
import { useMutation } from '@tanstack/react-query';

import type Field from '@/shared/entities/field';
import { controls } from '@/renderer/components/fields/controls';
import { Shortcut, useMod } from '@/renderer/components/shortcut';
import { FieldsContext } from '@/renderer/context/fields';
import { RowsContext } from '@/renderer/context/rows';
import { WorkspacesContext } from '@/renderer/context/workspaces';
import { queryClient, trpc } from '@/renderer/trpc';
import { definition } from '@/shared/fields/definition';
import { types } from '@/shared/fields/types';
import { SampleRunItems, confirmRun } from '../run';
import { ConditionEditor } from './condition';
import { editors, ui } from './editors';

type Values = Pick<
  Field,
  'name' | 'type' | 'control' | 'metadata' | 'condition'
>;

/** The type of the field, and the field edited, or null for a new one. */
type Props = { type: Field['type']; field: Field | null; onDone: () => void };

/** Making a column, or changing one. What it was made from stays as it was. */
const FieldForm: FunctionComponent<Props> = ({ type, field, onDone }) => {
  const workspaces = useContext(WorkspacesContext);
  const fields = useContext(FieldsContext);
  const rows = useContext(RowsContext);
  const fieldsKey = trpc.field.list.queryKey({
    workspace: workspaces.id,
    table: fields.table.id
  });

  const mod = useMod();
  const createField = useMutation(trpc.field.create.mutationOptions());
  const updateField = useMutation(trpc.field.update.mutationOptions());

  const [initialValues] = useState<Values>(
    field ?? {
      name: ui[type].preset ? types[type].name : '',
      type,
      control: types[type].controls[0],
      metadata: {},
      condition: null
    }
  );
  const [data, setData] = useState(initialValues);
  const [submitted, setSubmitted] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const { preset, Editor: TypeEditor } = ui[type];
  const { runnable, controls: options } = types[type];
  const { Editor: ControlEditor, icon: ControlIcon } = controls[data.control];
  const result = definition.schema(data).safeParse(data.metadata);
  const conditionResult = definition.condition.safeParse(data.condition);
  const issues: Record<string, string> = {};

  if (!result.success)
    for (const { path, message } of result.error.issues)
      issues[path.join('.')] ??= message;
  if (!conditionResult.success)
    for (const { path, message } of conditionResult.error.issues)
      issues[['condition', ...path].join('.')] ??= message;
  if (!data.name.trim()) issues.name = 'A column needs a name';

  const hasChanges = data !== initialValues;
  const ready = hasChanges && !Object.keys(issues).length;
  const errors = submitted ? issues : {};
  const busy = createField.isPending || updateField.isPending;
  const index = fields.list.findIndex(({ id }) => id === field?.id);
  const editorProps = {
    columns: index < 0 ? fields.list : fields.list.slice(0, index),
    metadata: data.metadata,
    errors,
    onChange: (patch: Record<string, unknown>) =>
      setData((values) => ({
        ...values,
        metadata: { ...values.metadata, ...patch }
      }))
  };

  const set = (patch: Partial<Values>) =>
    setData((values) => ({ ...values, ...patch }));

  const save = async (onSave?: (entity: Field) => unknown) => {
    if (busy) return;

    try {
      const entity = field
        ? await updateField.mutateAsync({
            workspace: workspaces.id,
            id: field.id,
            name: data.name,
            control: data.control,
            metadata: data.metadata,
            condition: data.condition
          })
        : await createField.mutateAsync({
            workspace: workspaces.id,
            ...data,
            table: fields.table.id
          });

      await queryClient.invalidateQueries({ queryKey: fieldsKey });
      await onSave?.(entity);
      onDone();
    } catch {
      return;
    }
  };

  const submit = () => (ready ? save() : setSubmitted(true));

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      onKeyDown={getHotkeyHandler([['mod+Enter', submit]])}
    >
      <Stack gap='xs' p='xs'>
        {TypeEditor && <TypeEditor {...editorProps} />}
        {!preset && (
          <>
            <TextInput
              label='Column name'
              placeholder='Fit'
              maxLength={200}
              value={data.name}
              error={errors.name}
              onChange={(e) => set({ name: e.currentTarget.value })}
            />
            <Select
              label='Column type'
              data={options.map((value) => ({
                value,
                label: editors.control(type, value).label
              }))}
              leftSection={<ControlIcon size={14} />}
              renderOption={({ option }) => {
                const { icon: Icon } =
                  controls[option.value as Field['control']];

                return (
                  <Group gap='xs' wrap='nowrap'>
                    <Icon size={14} />
                    {option.label}
                  </Group>
                );
              }}
              value={data.control}
              onChange={(control) =>
                set({ control: control as Field['control'] })
              }
            />
            {ControlEditor && <ControlEditor {...editorProps} />}
          </>
        )}
        {runnable && (
          <ConditionEditor
            columns={editorProps.columns}
            errors={errors}
            value={data.condition}
            onChange={(value) => set({ condition: value })}
          />
        )}
        {!runnable ? (
          <Button type='submit' fullWidth loading={busy} disabled={!hasChanges}>
            <Shortcut keys={[mod, '↵']}>
              {field ? 'Save changes' : 'Create column'}
            </Shortcut>
          </Button>
        ) : (
          <Menu
            trigger='click-hover'
            position='bottom'
            width='target'
            withinPortal={false}
            returnFocus={false}
            disabled={!ready || busy}
            opened={menuOpen && ready && !busy}
            onChange={(open) => setMenuOpen(open && ready)}
          >
            <Menu.Target>
              <Button
                fullWidth
                loading={busy}
                disabled={!hasChanges}
                rightSection={<IconChevronDown size={14} />}
                onClick={() => !ready && submit()}
              >
                {field ? 'Save changes' : 'Create column'}
              </Button>
            </Menu.Target>
            <Menu.Dropdown>
              <SampleRunItems
                disabled={!rows.count}
                onRun={(take) =>
                  save((entity) =>
                    rows
                      .items(take)
                      .then((items) =>
                        fields.run(entity, { items, force: true })
                      )
                  )
                }
              />
              <Menu.Item
                leftSection={<IconPlayerPlay size={14} />}
                disabled={!rows.count}
                onClick={() =>
                  save((entity) =>
                    confirmRun(data, rows.count ?? 0, () => fields.run(entity))
                  )
                }
              >
                All rows
              </Menu.Item>
              <Menu.Divider />
              <Menu.Item
                leftSection={<IconDeviceFloppy size={14} />}
                onClick={() => save()}
              >
                <Shortcut keys={[mod, '↵']}>Save without running</Shortcut>
              </Menu.Item>
            </Menu.Dropdown>
          </Menu>
        )}
      </Stack>
    </form>
  );
};

export default FieldForm;
