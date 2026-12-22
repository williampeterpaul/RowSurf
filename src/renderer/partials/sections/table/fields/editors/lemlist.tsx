import { FunctionComponent, useEffect } from 'react';
import { Group, Input, Select, Stack, Switch, Text } from '@mantine/core';
import { useQuery } from '@tanstack/react-query';

import { trpc } from '@/renderer/trpc';
import type { Pair } from '@/shared/actions/shared';
import { preset, type Lemlist } from '@/shared/actions/lemlist/schema';
import type { EditorProps } from '@/renderer/components/fields/controls';

import { ColumnSelect } from '../column';
import { AccountSelect } from './account';
import { ColumnPairs, presetPairs } from './pairs';

type Campaign = { id: string; name: string };

export const LemlistEditor: FunctionComponent<EditorProps<Lemlist>> = ({
  columns,
  metadata,
  errors = {},
  onChange
}) => {
  const campaigns = useQuery(
    trpc.integration.query.queryOptions(
      { id: metadata.integration ?? '', feature: 'campaigns' },
      { enabled: !!metadata.integration }
    )
  );

  const campaignList = (campaigns.data as Campaign[] | undefined) ?? [];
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
  const errorCampaign =
    campaigns.error && (campaigns.error.message || 'Unable to load campaigns');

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
          provider='Lemlist'
          button='Connect a Lemlist account'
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
              : campaigns.isPending
              ? 'Loading campaigns…'
              : 'Select a campaign'
          }
          nothingFoundMessage='No campaigns found'
          disabled={!metadata.integration}
          error={errors.campaign ?? errorCampaign}
          data={campaignList.map(({ id, name }) => ({
            value: id,
            label: name
          }))}
          value={metadata.campaign ?? null}
          onChange={(campaign) => campaign && onChange({ campaign })}
        />
      </Stack>
      <Switch
        label='Skip leads already in another campaign'
        checked={!!metadata.deduplicate}
        onChange={(e) => onChange({ deduplicate: e.currentTarget.checked })}
      />
      <Input.Wrapper label='Fields'>
        <Stack gap={4}>
          {preset.map(({ key, label }, i) => (
            <Group key={key} gap={4} wrap='nowrap' align='flex-start'>
              <Text w={110} mt={3} truncate>
                {label}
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
