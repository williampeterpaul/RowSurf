import { FunctionComponent } from 'react';
import { ActionIcon, Menu, type MenuProps } from '@mantine/core';
import { IconDots } from '@tabler/icons-react';

interface Props extends MenuProps {
  /** In a row that's a button or link itself, and so can't hold another. */
  nested?: boolean;
}

/** What else can be done with a row, behind the dots at its end. */
const RowMenu: FunctionComponent<Props> = ({ nested, children, ...props }) => (
  <Menu position='bottom-end' width={160} {...props}>
    <Menu.Target>
      <ActionIcon
        component={nested ? 'span' : 'button'}
        role='button'
        size='sm'
        aria-label='Options'
      >
        <IconDots size={14} />
      </ActionIcon>
    </Menu.Target>
    <Menu.Dropdown>{children}</Menu.Dropdown>
  </Menu>
);

export default RowMenu;
