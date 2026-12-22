import { FunctionComponent } from 'react';

import type { EditorProps } from '@/renderer/components/fields/controls';

import { Template } from '../template';

export const promptEditor =
  (placeholder: string): FunctionComponent<EditorProps> =>
  ({ columns, metadata, errors, onChange }) =>
    (
      <Template
        columns={columns}
        autoFocus
        error={errors?.prompt}
        placeholder={placeholder}
        value={typeof metadata.prompt === 'string' ? metadata.prompt : ''}
        onChange={(prompt) => onChange({ prompt })}
      />
    );
