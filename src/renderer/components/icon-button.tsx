import { FunctionComponent } from 'react';
import {
  ActionIcon,
  ActionIconProps,
  ElementProps,
  Tooltip
} from '@mantine/core';

import { Shortcut, useMod } from '@/renderer/components/shortcut';

interface Props
  extends ActionIconProps,
    ElementProps<'button', keyof ActionIconProps> {
  label: string;
  /** The key that presses it along with ⌘ or Ctrl. */
  shortcut?: string;
}

/** An icon as a button, named by its tooltip, which gives way to a menu it opens. */
const IconButton: FunctionComponent<Props> = ({
  label,
  shortcut,
  ...props
}) => {
  const mod = useMod();

  return (
    <Tooltip
      label={
        shortcut ? <Shortcut keys={[mod, shortcut]}>{label}</Shortcut> : label
      }
      disabled={!!props['aria-expanded']}
    >
      <ActionIcon aria-label={label} {...props} />
    </Tooltip>
  );
};

export default IconButton;
