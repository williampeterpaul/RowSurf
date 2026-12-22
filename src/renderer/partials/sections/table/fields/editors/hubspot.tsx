import { FunctionComponent, useEffect } from 'react';
import { Group, Input, Select, Stack, Text } from '@mantine/core';
import { useQuery } from '@tanstack/react-query';

import { trpc } from '@/renderer/trpc';
import type { Pair } from '@/shared/actions/shared';
import { preset, type HubSpot } from '@/shared/actions/hubspot/schema';
import type { EditorProps } from '@/renderer/components/fields/controls';

import { ColumnSelect } from '../column';
import { AccountSelect } from './account';
import { ColumnPairs, presetPairs } from './pairs';

type List = { id: string; name: string };

export const HubSpotEditor: FunctionComponent<EditorProps<HubSpot>> = ({
  columns,
  metadata,
  errors = {},
  onChange
}) => {
  const lists = useQuery(
    trpc.integration.query.queryOptions(
      { id: metadata.integration ?? '', feature: 'lists' },
      { enabled: !!metadata.integration }
    )
  );

  const items = (lists.data as List[] | undefined) ?? [];
  const content = metadata.content ?? [];
  const fields = preset.map(
    ({ key }): Pair => ({
      key,
      value: content.find((pair) => pair.key === key)?.value ?? ''
    })
  );
  const properties = content.filter(
    (pair) => !preset.some((field) => field.key === pair.key)
  );
  const errorList =
    lists.error && (lists.error.message || 'Unable to load lists');

  useEffect(() => {
    if (!metadata.content) onChange({ content: presetPairs(preset, columns) });
  }, []);

  const update = (patch: { fields?: Pair[]; properties?: Pair[] }) =>
    onChange({
      content: [
        ...(patch.fields ?? fields),
        ...(patch.properties ?? properties)
      ]
    });

  return (
    <Stack gap='md'>
      <Stack gap='xs'>
        <AccountSelect
          provider='HubSpot'
          button='Connect a HubSpot account'
          value={metadata.integration}
          error={errors.integration}
          onChange={(id) => onChange({ integration: id, list: null })}
        />
        <Select
          label='List'
          searchable
          clearable
          placeholder={
            !metadata.integration
              ? 'Select an account first'
              : lists.isPending
              ? 'Loading lists…'
              : 'No list'
          }
          nothingFoundMessage='No static lists found'
          disabled={!metadata.integration}
          error={errors.list ?? errorList}
          data={items.map(({ id, name }) => ({
            value: id,
            label: name
          }))}
          value={metadata.list ?? null}
          onChange={(list) => onChange({ list })}
        />
      </Stack>
      <Input.Wrapper label='Properties'>
        <Stack gap={4}>
          {preset.map(({ key, label }, i) => (
            <Group key={key} gap={4} wrap='nowrap' align='flex-start'>
              <Text w={110} mt={3} truncate>
                {label}
                {key === 'email' && (
                  <Text span c='red'>
                    {' '}
                    *
                  </Text>
                )}
              </Text>
              <ColumnSelect
                columns={columns}
                error={
                  errors[`content.${i}.value`] ??
                  (key === 'email' ? errors.content : undefined)
                }
                value={fields[i].value}
                onChange={(value) =>
                  update({
                    fields: fields.map((field, n) =>
                      n === i ? { ...field, value } : field
                    )
                  })
                }
              />
            </Group>
          ))}
          <ColumnPairs
            columns={columns}
            pairs={properties}
            errors={errors}
            offset={preset.length}
            placeholder='Internal name'
            onChange={(properties) => update({ properties })}
          />
        </Stack>
      </Input.Wrapper>
    </Stack>
  );
};
