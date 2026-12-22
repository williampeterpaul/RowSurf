import { FunctionComponent, useState } from 'react';
import { SegmentedControl, Stack, Text } from '@mantine/core';

import type { EditorProps } from '@/renderer/components/fields/controls';
import type { Script } from '@/shared/entities/field';

import { Template } from './template';

type Mode = 'Describe' | 'JavaScript';

type Props = Pick<EditorProps, 'columns' | 'errors'> & {
  autoFocus: boolean;
  path: string;
  placeholders: Record<Mode, string>;
  help?: string;
  value: Script;
  onChange: (value: Script) => void;
};

export const ScriptEditor: FunctionComponent<Props> = ({
  columns,
  errors,
  autoFocus,
  path,
  placeholders,
  help,
  value,
  onChange
}) => {
  const [prompt, setPrompt] = useState(value.prompt ?? '');

  const mode: Mode = value.prompt === undefined ? 'JavaScript' : 'Describe';
  const modes = {
    Describe: {
      text: value.prompt ?? '',
      error: errors?.[`${path}.prompt`],
      help: 'Written as JavaScript when you save.',
      onChange: (text: string) => {
        setPrompt(text);
        onChange({ prompt: text, code: value.code });
      }
    },
    JavaScript: {
      text: value.code,
      error: errors?.[`${path}.code`],
      help,
      onChange: (code: string) => onChange({ code })
    }
  };
  const entry = modes[mode];

  return (
    <Stack gap={8}>
      <SegmentedControl
        fullWidth
        data={Object.keys(modes)}
        value={mode}
        onChange={(option) =>
          onChange(
            option === 'Describe'
              ? { prompt, code: value.code }
              : { code: value.code }
          )
        }
      />
      <Stack gap={4}>
        <Template
          key={mode}
          autoFocus={autoFocus}
          columns={columns}
          placeholder={placeholders[mode]}
          value={entry.text}
          error={entry.error ?? errors?.[path]}
          onChange={entry.onChange}
        />
        {entry.help && (
          <Text size='xs' c='dimmed'>
            {entry.help}
          </Text>
        )}
      </Stack>
    </Stack>
  );
};
