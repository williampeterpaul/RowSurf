import { FunctionComponent, ReactNode, useState } from 'react';
import { NavLink, Tooltip } from '@mantine/core';
import { TablerIcon } from '@tabler/icons-react';
import { Link } from 'wouter';

export type NavItemProps = {
  icon: TablerIcon;
  label: string;
  active?: boolean;
  action?: ReactNode;
  compact?: boolean;
  href?: string;
  onClick?: () => void;
};

const NavItem: FunctionComponent<NavItemProps> = ({
  icon: Icon,
  label,
  active,
  action,
  compact,
  href,
  onClick
}) => {
  const [truncated, setTruncated] = useState(false);

  return (
    <Tooltip
      label={label}
      position='right'
      withArrow
      disabled={!compact && !truncated}
      onMouseEnter={(e) => {
        const body =
          e.currentTarget.querySelector<HTMLElement>('[data-no-wrap]');

        setTruncated(!!body && body.scrollWidth > body.clientWidth);
      }}
    >
      <NavLink
        renderRoot={(props) =>
          href ? <Link href={href} {...props} /> : <button {...props} />
        }
        label={label}
        noWrap
        active={active}
        onClick={onClick}
        aria-label={label}
        c='var(--app-nav-color)'
        leftSection={<Icon size={16} />}
        rightSection={
          action && (
            <span className='contents collapsed:hidden'>
              <span
                className='hidden group-hover:flex has-data-expanded:flex'
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                }}
              >
                {action}
              </span>
            </span>
          )
        }
        classNames={{
          root: 'group h-6.5 gap-2 rounded-md px-2 py-0 collapsed:justify-center collapsed:gap-0',
          section: 'm-0 text-dimmed',
          body: 'collapsed:hidden'
        }}
      />
    </Tooltip>
  );
};

export default NavItem;
