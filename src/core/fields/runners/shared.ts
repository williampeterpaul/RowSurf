import { render } from '@/core/ai/render';

import { prompt, token } from '@/shared/fields/prompt';
import type { Inputs, Runner } from './types';

export const tokens = ({ row, context }: Inputs): Record<string, unknown> => ({
  ...Object.fromEntries(row.map(({ key, value }) => [key, value])),
  ...Object.fromEntries(
    Object.entries(context).map(([key, value]) => [`context:${key}`, value])
  )
});

export const question = {
  row: true,
  render: (field, inputs) =>
    render({
      question: token.fill(field.metadata.prompt as string, tokens(inputs)),
      row: Object.fromEntries(
        inputs.row
          .map(({ label, value }) => [label, prompt.format(value)])
          .filter(([, text]) => text)
      )
    })
} satisfies Pick<Runner, 'row' | 'render'>;
