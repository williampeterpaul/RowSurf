import { FunctionComponent, ReactNode } from 'react';
import { Group, Menu, Paper, Stack, Text, Title } from '@mantine/core';
import { IconPencil, IconTrash } from '@tabler/icons-react';

export const anchor = (title: string): string =>
  title.toLowerCase().replace(/[^a-z]+/g, '-');

export const rowItems = (
  <>
    <Menu.Item leftSection={<IconPencil size={14} />}>Rename</Menu.Item>
    <Menu.Item color='red' leftSection={<IconTrash size={14} />}>
      Delete
    </Menu.Item>
  </>
);

export const Section: FunctionComponent<{
  title: string;
  description: string;
  children: ReactNode;
}> = ({ title, description, children }) => (
  <Stack
    component='section'
    id={anchor(title)}
    gap='md'
    className='scroll-mt-6'
  >
    <div>
      <Title order={3}>{title}</Title>
      <Text c='dimmed'>{description}</Text>
    </div>
    {children}
  </Stack>
);

export const Frame: FunctionComponent<{ children: ReactNode }> = ({
  children
}) => (
  <Paper withBorder p='md'>
    <Group gap='xl' align='flex-start'>
      {children}
    </Group>
  </Paper>
);

export const Example: FunctionComponent<{
  label: string;
  children: ReactNode;
}> = ({ label, children }) => (
  <Stack gap={6} align='flex-start'>
    {children}
    <Text size='xs' c='dimmed' ff='monospace'>
      {label}
    </Text>
  </Stack>
);
