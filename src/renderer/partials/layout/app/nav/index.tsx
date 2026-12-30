import {
  ActionIcon,
  Divider,
  Group,
  Menu,
  ScrollArea,
  Skeleton,
  Text,
  UnstyledButton,
  useMantineTheme
} from '@mantine/core';
import { useMediaQuery } from '@mantine/hooks';
import {
  IconCheck,
  IconNotes,
  IconPlug,
  IconPlus,
  IconRefresh,
  IconRobot,
  IconSelector,
  IconSettings
} from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { FunctionComponent, useContext } from 'react';

import IconButton from '@/renderer/components/icon-button';
import { WorkspacesContext } from '@/renderer/context/workspaces';
import { useCreateTable } from '@/renderer/hooks/use-create-table';
import { useSettings } from '@/renderer/hooks/use-settings';
import { useUpdate } from '@/renderer/hooks/use-update';
import { trpc } from '@/renderer/trpc';
import NavItem, { NavItemProps } from './item';
import NavTables from './tables';

const WorkspaceButton: FunctionComponent = () => {
  const workspaces = useContext(WorkspacesContext);

  const settings = useSettings();
  const theme = useMantineTheme();
  const desktop = useMediaQuery(`(min-width: ${theme.breakpoints.sm})`);
  const list = useQuery(trpc.workspace.list.queryOptions());

  const items = list.data ?? [];

  return (
    <Group
      wrap='nowrap'
      gap={4}
      className='h-10 px-1.5 collapsed:h-auto collapsed:flex-col collapsed:py-1.5'
    >
      <Menu position={desktop ? 'right-end' : 'top'} width={260}>
        <Menu.Target>
          <UnstyledButton
            aria-label='Switch workspace'
            className='flex h-6.5 min-w-0 flex-1 items-center gap-2 rounded-md px-2 text-text hover:bg-hover collapsed:flex-none'
          >
            <IconSelector size={16} className='shrink-0' />
            {workspaces.workspace ? (
              <Text fw={500} truncate className='collapsed:hidden'>
                {workspaces.workspace.name}
              </Text>
            ) : (
              <Skeleton h={12} w='60%' className='collapsed:hidden' />
            )}
          </UnstyledButton>
        </Menu.Target>
        <Menu.Dropdown>
          {items.map((workspace) => (
            <Menu.Item
              key={workspace.id}
              rightSection={
                workspace.id === workspaces.workspace?.id && (
                  <IconCheck size={14} />
                )
              }
              onClick={() =>
                workspace.id !== workspaces.workspace?.id &&
                workspaces.change(workspace.id)
              }
            >
              <Text size='sm' truncate>
                {workspace.name}
              </Text>
            </Menu.Item>
          ))}
          {items.length > 0 && <Menu.Divider />}
          <Menu.Item
            leftSection={<IconPlus size={14} />}
            onClick={workspaces.create}
          >
            New workspace
          </Menu.Item>
        </Menu.Dropdown>
      </Menu>
      <ActionIcon aria-label='Settings' onClick={() => settings.open()}>
        <IconSettings size={16} />
      </ActionIcon>
    </Group>
  );
};

type Props = {
  compact?: boolean;
  onNavigate?: () => void;
  onToggleAgent: () => void;
};

const Navbar: FunctionComponent<Props> = ({
  compact = false,
  onNavigate,
  onToggleAgent
}) => {
  const workspaces = useContext(WorkspacesContext);

  const settings = useSettings();
  const update = useUpdate();
  const tables = useQuery(
    trpc.table.list.queryOptions({ workspace: workspaces.id })
  );
  const createTable = useCreateTable({ navigate: true });

  const actions: NavItemProps[] = [
    {
      icon: IconNotes,
      label: 'AI context',
      onClick: () => settings.open('context')
    },
    {
      icon: IconPlug,
      label: 'Integrations',
      onClick: () => settings.open('integration')
    },
    {
      icon: IconRobot,
      label: 'Agent',
      onClick: onToggleAgent
    }
  ];

  return (
    <nav className='flex min-h-0 flex-1 flex-col'>
      <div className='flex flex-col gap-0.5 p-1.5'>
        {actions.map((action) => (
          <NavItem
            key={action.label}
            {...action}
            compact={compact}
            onClick={() => {
              action.onClick?.();
              onNavigate?.();
            }}
          />
        ))}
      </div>
      <Divider />

      <ScrollArea className='min-h-0' flex={1} scrollbars='y'>
        <div className='flex flex-col gap-0.5 p-1.5'>
          <Group
            justify='space-between'
            wrap='nowrap'
            className='h-6.5 px-2 collapsed:hidden'
          >
            <Text size='xs' fw={500} c='dimmed' truncate>
              Tables
            </Text>
            <IconButton
              label='New table'
              shortcut='N'
              size='sm'
              onClick={() => {
                createTable.mutate();
                onNavigate?.();
              }}
            >
              <IconPlus size={14} />
            </IconButton>
          </Group>
          {tables.isPending ? (
            [60, 45, 70, 50].map((width, i) => (
              <Group
                key={i}
                gap={8}
                wrap='nowrap'
                className='h-6.5 px-2 collapsed:justify-center'
              >
                <Skeleton h={16} w={16} radius='sm' />
                <Skeleton h={8} w={`${width}%`} className='collapsed:hidden' />
              </Group>
            ))
          ) : (
            <NavTables compact={compact} onNavigate={onNavigate} />
          )}
        </div>
      </ScrollArea>
      <Divider />

      {update.status === 'ready' && (
        <>
          <div className='flex flex-col p-1.5'>
            <NavItem
              icon={IconRefresh}
              label='Restart to update'
              compact={compact}
              onClick={() => window.update?.install()}
            />
          </div>
          <Divider />
        </>
      )}

      <WorkspaceButton />
    </nav>
  );
};

export default Navbar;
