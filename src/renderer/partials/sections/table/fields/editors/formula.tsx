import { FunctionComponent } from 'react';
import { Input, Stack } from '@mantine/core';

import type { EditorProps } from '@/renderer/components/fields/controls';
import type { Script } from '@/shared/entities/field';

import { ScriptEditor } from '../script';

export const FormulaEditor: FunctionComponent<EditorProps> = ({
  columns,
  metadata,
  errors,
  onChange
}) => (
  <Stack gap={8}>
    <Input.Label mb={0}>Formula</Input.Label>
    <ScriptEditor
      columns={columns}
      errors={errors}
      autoFocus
      path='script'
      placeholders={{
        Describe:
          'Small when {{Headcount}} is under 50, Mid under 500, otherwise Large',
        JavaScript:
          "{{Headcount}} < 50 ? 'Small' : {{Headcount}} < 500 ? 'Mid' : 'Large'"
      }}
      value={
        (metadata.script as Script | undefined) ?? { prompt: '', code: '' }
      }
      onChange={(script) => onChange({ script })}
    />
  </Stack>
);
