import { FunctionComponent, useEffect } from 'react';
import { Group, Input, Select, Stack, Switch, Text } from '@mantine/core';
import { useQuery } from '@tanstack/react-query';

import { trpc } from '@/renderer/trpc';
import type { Pair } from '@/shared/actions/shared';
import { preset, type PlusVibe } from '@/shared/actions/plusvibe/schema';
import type { EditorProps } from '@/renderer/components/fields/controls';

import { ColumnSelect } from '../column';
import { AccountSelect } from './account';
import { ColumnPairs, presetPairs } from './pairs';

type Workspace = {
  id: string;
  name: string;
  campaigns: { id: string; name: string }[];
};

export const PlusVibeEditor: FunctionComponent<EditorProps<PlusVibe>> = ({
  columns,
  metadata,
  errors = {},
  onChange
}) => {
  const workspaces = useQuery(
    trpc.integration.query.queryOptions(
      { id: metadata.integration ?? '', feature: 'campaigns' },
      { enabled: !!metadata.integration }
    )
  );

  const workspaceList = (workspaces.data as Workspace[] | undefined) ?? [];
  const content = metadata.content ?? [];
  const fields = preset.map(
    ({ key }): Pair => ({
      key,
      value: content.find((pair) => pair.key === key)?.value ?? ''
    })
  );
  const variables = content.filter(
    (pair) => !preset.some((field) => field.key === pair.key)
  );
  const options = workspaceList
    .filter(({ campaigns }) => campaigns.length)
    .map(({ name, campaigns }) => ({
      group: name,
      items: campaigns.map(({ id, name }) => ({ value: id, label: name }))
    }));
  const errorCampaign =
    workspaces.error &&
    (workspaces.error.message || 'Unable to load campaigns');

  useEffect(() => {
    if (!metadata.content) onChange({ content: presetPairs(preset, columns) });
  }, []);

  const update = (patch: { fields?: Pair[]; variables?: Pair[] }) =>
    onChange({
      content: [...(patch.fields ?? fields), ...(patch.variables ?? variables)]
    });

  return (
    <Stack gap='md'>
      <Stack gap='xs'>
        <AccountSelect
          provider='PlusVibe'
          button='Connect a PlusVibe account'
          value={metadata.integration}
          error={errors.integration}
          onChange={(id) => onChange({ integration: id, campaign: undefined })}
        />
        <Select
          label='Campaign'
          searchable
          placeholder={
            !metadata.integration
              ? 'Select an account first'
              : workspaces.isPending
              ? 'Loading campaigns…'
              : 'Select a campaign'
          }
          nothingFoundMessage='No campaigns found'
          disabled={!metadata.integration}
          error={errors.campaign ?? errorCampaign}
          data={options}
          value={metadata.campaign?.id ?? null}
          onChange={(id) => {
            const workspace = workspaceList.find(({ campaigns }) =>
              campaigns.some((campaign) => campaign.id === id)
            );

            if (id && workspace)
              onChange({ campaign: { id, workspace: workspace.id } });
          }}
        />
      </Stack>
      <Stack gap={6}>
        <Switch
          label='Skip if lead is already in the workspace'
          checked={!!metadata.skipWorkspace}
          onChange={(e) => onChange({ skipWorkspace: e.currentTarget.checked })}
        />
        <Switch
          label='Skip if lead is already in an active or paused campaign'
          checked={!!metadata.skipCampaign}
          onChange={(e) => onChange({ skipCampaign: e.currentTarget.checked })}
        />
      </Stack>
      <Input.Wrapper label='Fields'>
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
            pairs={variables}
            errors={errors}
            offset={preset.length}
            placeholder='Variable'
            onChange={(variables) => update({ variables })}
          />
        </Stack>
      </Input.Wrapper>
    </Stack>
  );
};
