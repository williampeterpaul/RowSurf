import { FunctionComponent } from 'react';
import { Input, Select, Stack } from '@mantine/core';

import { tools, type Harvest } from '@/shared/enrichments/harvest/schema';
import type { EditorProps } from '@/renderer/components/fields/controls';

import { AccountSelect } from './account';
import { ToolInputs } from './inputs';

const toolList = Object.entries(tools).map(([id, { name }]) => ({
  value: id,
  label: name
}));

export const HarvestEditor: FunctionComponent<EditorProps<Harvest>> = ({
  columns,
  metadata,
  errors = {},
  onChange
}) => (
  <Stack gap='md'>
    <Stack gap='xs'>
      <AccountSelect
        provider='HarvestAPI'
        button='Connect a HarvestAPI account'
        value={metadata.integration}
        error={errors.integration}
        onChange={(id) => onChange({ integration: id })}
      />
      <Select
        label='Tool'
        placeholder='Select a tool'
        error={errors.tool}
        data={toolList}
        value={metadata.tool ?? null}
        onChange={(tool) =>
          tool && onChange({ tool: tool as Harvest['tool'], content: [] })
        }
      />
    </Stack>
    {metadata.tool && (
      <Input.Wrapper label='Inputs'>
        <ToolInputs
          columns={columns}
          inputs={tools[metadata.tool].inputs}
          content={metadata.content}
          onChange={(content) => onChange({ content })}
        />
      </Input.Wrapper>
    )}
  </Stack>
);
