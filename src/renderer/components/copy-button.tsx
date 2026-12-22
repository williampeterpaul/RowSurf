import { FunctionComponent } from 'react';
import { CopyButton as MantineCopyButton } from '@mantine/core';
import { IconCheck, IconCopy } from '@tabler/icons-react';

import IconButton from '@/renderer/components/icon-button';

type Props = {
  value: string;
  label: string;
};

const CopyButton: FunctionComponent<Props> = ({ value, label }) => (
  <MantineCopyButton value={value}>
    {({ copied, copy }) => {
      const Icon = copied ? IconCheck : IconCopy;

      return (
        <IconButton
          label={copied ? 'Copied' : 'Copy'}
          aria-label={`Copy ${label}`}
          size='sm'
          color={copied ? 'teal' : 'gray'}
          disabled={!value}
          onClick={copy}
        >
          <Icon size={14} />
        </IconButton>
      );
    }}
  </MantineCopyButton>
);

export default CopyButton;
