import { FunctionComponent } from 'react';
import { Group, Stack, Text, Tooltip } from '@mantine/core';

import type { EditorProps } from '@/renderer/components/fields/controls';
import type { Pair, ToolInput } from '@/shared/enrichments/shared';

import { ColumnInput } from '../column';

type Props = Pick<EditorProps, 'columns'> & {
  inputs: ToolInput[];
  content?: Pair[];
  onChange: (content: Pair[]) => void;
};

/** A tool's inputs, each with the column picked or text typed that fills it. */
export const ToolInputs: FunctionComponent<Props> = ({
  columns,
  inputs,
  content = [],
  onChange
}) => {
  const fields = inputs.map(
    ({ key }): Pair => ({
      key,
      value: content.find((pair) => pair.key === key)?.value ?? ''
    })
  );

  return (
    <Stack gap={4}>
      {inputs.map(({ key, required, description, example }, i) => (
        <Group key={key} gap={4} wrap='nowrap' align='flex-start'>
          <Tooltip
            label={description}
            disabled={!description}
            multiline
            maw={300}
          >
            <Group w={130} mt={3} gap={4} wrap='nowrap'>
              <Text truncate>{key}</Text>
              {required && <Text c='red'>*</Text>}
            </Group>
          </Tooltip>
          <ColumnInput
            columns={columns}
            placeholder={example || undefined}
            value={fields[i].value}
            onChange={(value) =>
              onChange(
                fields.map((field) =>
                  field.key === key ? { key, value } : field
                )
              )
            }
          />
        </Group>
      ))}
    </Stack>
  );
};
