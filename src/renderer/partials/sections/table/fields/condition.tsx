import { FunctionComponent, useState } from 'react';
import { Group, Input, Stack, Switch } from '@mantine/core';

import type { EditorProps } from '@/renderer/components/fields/controls';
import type Field from '@/shared/entities/field';

import { ScriptEditor } from './script';

type Props = Pick<EditorProps, 'columns' | 'errors'> & {
  value: Field['condition'];
  onChange: (value: Field['condition']) => void;
};

export const ConditionEditor: FunctionComponent<Props> = ({
  columns,
  errors,
  value,
  onChange
}) => {
  const [script, setScript] = useState<Field['condition']>(
    value ?? { prompt: '', code: '' }
  );

  return (
    <Stack gap={8}>
      <Group justify='space-between' wrap='nowrap'>
        <Input.Label mb={0}>Condition</Input.Label>
        <Switch
          label={<span className='font-mono text-xs'>Only run if</span>}
          labelPosition='left'
          checked={!!value}
          onChange={(e) => onChange(e.currentTarget.checked ? script : null)}
        />
      </Group>
      {value && (
        <ScriptEditor
          columns={columns}
          errors={errors}
          autoFocus={false}
          path='condition'
          placeholders={{
            Describe: '{{Website}} has a value and {{Headcount}} is over 50',
            JavaScript: '!!{{Website}} && {{Headcount}} > 50'
          }}
          help='Truthy values run the column, falsy values skip it.'
          value={value}
          onChange={(input) => {
            setScript(input);
            onChange(input);
          }}
        />
      )}
    </Stack>
  );
};
