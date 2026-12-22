import { ReactNode } from 'react';
import { Text, type MantineColor } from '@mantine/core';
import { useHotkeys } from '@mantine/hooks';
import { modals } from '@mantine/modals';

import { Shortcut, useMod } from './shortcut';

interface ConfirmOptions {
  title: string;
  description: string;
  /** What the button that confirms says. */
  label: string;
  color?: MantineColor;
  onConfirm: () => unknown;
}

const Confirm = ({
  children,
  onConfirm
}: {
  children: ReactNode;
  onConfirm: () => void;
}) => {
  const mod = useMod();
  useHotkeys([['mod+Enter', onConfirm]]);

  return <Shortcut keys={[mod, '↵']}>{children}</Shortcut>;
};

/** Asks before something that can't be undone, or that costs a lot. */
const open = ({
  title,
  description,
  label,
  color,
  onConfirm
}: ConfirmOptions): void => {
  const id = modals.openConfirmModal({
    title,
    children: <Text c='dimmed'>{description}</Text>,
    labels: {
      confirm: (
        <Confirm
          onConfirm={() => {
            modals.close(id);
            onConfirm();
          }}
        >
          {label}
        </Confirm>
      ),
      cancel: <Shortcut keys={['Esc']}>Cancel</Shortcut>
    },
    confirmProps: { color },
    groupProps: { justify: 'space-between' },
    onConfirm
  });
};

export const confirm = { open };
