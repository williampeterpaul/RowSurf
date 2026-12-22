import { FunctionComponent, useState } from 'react';
import {
  Anchor,
  Avatar,
  Badge,
  Button,
  Code,
  Group,
  Loader,
  Menu,
  Popover,
  Skeleton,
  Stack,
  Text,
  TextInput,
  Tooltip
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import {
  IconPencil,
  IconPlus,
  IconSettings,
  IconTrash
} from '@tabler/icons-react';

import type Integration from '@/shared/entities/integration';
import { confirm } from '@/renderer/components/confirm';
import Dash from '@/renderer/components/dash';
import { notify } from '@/renderer/components/notify';
import { Shortcut, useMod } from '@/renderer/components/shortcut';
import KeyConnector from '@/renderer/partials/integrations/key';

import { Example, Frame } from './shared';

export const Overlays: FunctionComponent = () => {
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);

  return (
    <>
      <Frame>
        <Example label='Menu · red for destructive'>
          <Menu position='bottom-start' width={220}>
            <Menu.Target>
              <Button variant='default'>Open menu</Button>
            </Menu.Target>
            <Menu.Dropdown>
              <Menu.Label>Table</Menu.Label>
              <Menu.Item leftSection={<IconPencil size={14} />}>
                Rename
              </Menu.Item>
              <Menu.Item leftSection={<IconSettings size={14} />}>
                Settings
              </Menu.Item>
              <Menu.Divider />
              <Menu.Item color='red' leftSection={<IconTrash size={14} />}>
                Delete
              </Menu.Item>
            </Menu.Dropdown>
          </Menu>
        </Example>
        <Example label='Popover form'>
          <Popover
            opened={popoverOpen}
            onChange={setPopoverOpen}
            position='bottom-start'
            width={280}
          >
            <Popover.Target>
              <Button
                variant='default'
                leftSection={<IconPencil size={14} />}
                onClick={() => setPopoverOpen((opened) => !opened)}
              >
                Fill column
              </Button>
            </Popover.Target>
            <Popover.Dropdown p={0}>
              <Stack gap='xs' p='sm'>
                <TextInput aria-label='Value' placeholder='Value' />
              </Stack>
              <Group
                justify='flex-end'
                gap='xs'
                p='xs'
                className='border-t border-border'
              >
                <Button variant='default' onClick={() => setPopoverOpen(false)}>
                  Cancel
                </Button>
                <Button onClick={() => setPopoverOpen(false)}>Save</Button>
              </Group>
            </Popover.Dropdown>
          </Popover>
        </Example>
        <Example label='Tooltip · multiline w={260}'>
          <Tooltip
            label='Add a column that AI fills in for each row.'
            multiline
            w={260}
            withArrow
          >
            <Button leftSection={<IconPlus size={14} />}>Add column</Button>
          </Tooltip>
        </Example>
        <Example label='ConnectorModal'>
          <Button variant='default' onClick={() => setModalOpen(true)}>
            Connect account
          </Button>
        </Example>
        <Example label='confirm.open'>
          <Button
            variant='default'
            c='red'
            onClick={() =>
              confirm.open({
                title: 'Delete this workspace?',
                description: 'This action cannot be reversed.',
                label: 'Delete',
                color: 'red',
                onConfirm: () => undefined
              })
            }
          >
            Delete workspace
          </Button>
        </Example>
        <Example label='notify.error'>
          <Button
            variant='default'
            onClick={() => notify.error('Could not delete workspace')}
          >
            Show error
          </Button>
        </Example>
        <Example label='notifications · long work'>
          <Button
            variant='default'
            onClick={() =>
              notifications.show({
                loading: true,
                message: 'Importing 1,240 rows'
              })
            }
          >
            Show progress
          </Button>
        </Example>
      </Frame>
      {modalOpen && (
        <KeyConnector
          provider='HubSpot'
          onSubmit={async () => ({} as Integration)}
          onClose={() => setModalOpen(false)}
        />
      )}
    </>
  );
};

export const Display: FunctionComponent = () => {
  const mod = useMod();

  return (
    <Frame>
      <Example label='Badge · light, sm, monospace'>
        <Badge color='var(--mantine-color-dimmed)'>Default</Badge>
      </Example>
      <Example label="Avatar · radius='sm' for workspaces">
        <Avatar name='RowSurf' radius='sm' />
      </Example>
      <Example label='Dash · a missing value'>
        <Dash />
      </Example>
      <Example label='Loader'>
        <Group gap='md'>
          <Loader size={16} color='var(--mantine-color-gray-light-color)' />
          <Loader size={10} color='currentColor' />
        </Group>
      </Example>
      <Example label='Skeleton'>
        <Stack gap={8} w={160}>
          <Skeleton h={12} w='60%' />
          <Skeleton h={8} w='90%' />
        </Stack>
      </Example>
      <Example label='Shortcut · useMod()'>
        <Shortcut keys={[mod, 'K']}>Search</Shortcut>
      </Example>
      <Example label='Code block · on the surface'>
        <Code block>npm run dev</Code>
      </Example>
      <Example label='empty state'>
        <Text c='dimmed'>
          No tables yet.{' '}
          <Anchor component='button' inherit>
            New table
          </Anchor>
        </Text>
      </Example>
    </Frame>
  );
};
