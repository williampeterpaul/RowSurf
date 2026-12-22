import { FunctionComponent } from 'react';
import { Input, Stack } from '@mantine/core';

import {
  inputs,
  type NeverBounce
} from '@/shared/enrichments/neverbounce/schema';
import type { EditorProps } from '@/renderer/components/fields/controls';

import { AccountSelect } from './account';
import { ToolInputs } from './inputs';

export const NeverBounceEditor: FunctionComponent<EditorProps<NeverBounce>> = ({
  columns,
  metadata,
  errors = {},
  onChange
}) => (
  <Stack gap='md'>
    <AccountSelect
      provider='NeverBounce'
      button='Connect a NeverBounce account'
      value={metadata.integration}
      error={errors.integration}
      onChange={(id) => onChange({ integration: id })}
    />
    <Input.Wrapper label='Inputs' error={errors.content}>
      <ToolInputs
        columns={columns}
        inputs={inputs}
        content={metadata.content}
        onChange={(content) => onChange({ content })}
      />
    </Input.Wrapper>
  </Stack>
);
