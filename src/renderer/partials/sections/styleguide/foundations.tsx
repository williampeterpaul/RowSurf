import { FunctionComponent, ReactNode } from 'react';
import {
  ActionIcon,
  Box,
  Divider,
  getPrimaryShade,
  Group,
  Paper,
  SimpleGrid,
  Stack,
  Table,
  Text,
  Title,
  Tooltip,
  useMantineTheme
} from '@mantine/core';
import {
  IconLayoutSidebar,
  IconNotes,
  IconSettings,
  IconSparkles,
  IconTable
} from '@tabler/icons-react';

import { variables } from '@/renderer/theme';
import { palette } from '@/renderer/theme/palettes';
import NavItem from '@/renderer/partials/layout/app/nav/item';
import { Example, Frame } from './shared';

const Row: FunctionComponent<{ label: string; children: ReactNode }> = ({
  label,
  children
}) => (
  <Group gap='md' wrap='nowrap'>
    <Text size='xs' c='dimmed' ff='monospace' w={96} className='shrink-0'>
      {label}
    </Text>
    {children}
  </Group>
);

const icons = [
  { size: 14, use: 'buttons, menus, inputs, tabs, tiles' },
  { size: 16, use: 'on their own, nav items' }
];

const sample = 'Research every row, a column at a time';

const px = (value: string) =>
  `${parseFloat(value.replace('calc(', '')) * 16}px`;

const Swatch: FunctionComponent<{ value: string; base: string }> = ({
  value,
  base
}) => (
  <Group gap='xs' wrap='nowrap'>
    <Box
      w={32}
      h={20}
      bg={base}
      bdrs='sm'
      className='shrink-0 overflow-hidden border border-border'
    >
      <Box h='100%' bg={value} />
    </Box>
    <Text size='xs' ff='monospace'>
      {value}
    </Text>
  </Group>
);

const Swatches: FunctionComponent<{
  label: string;
  rows: { name: string; light: string; dark: string }[];
}> = ({ label, rows }) => (
  <Paper withBorder className='overflow-hidden'>
    <Table.ScrollContainer minWidth={640}>
      <Table verticalSpacing='xs'>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>{label}</Table.Th>
            <Table.Th>Light</Table.Th>
            <Table.Th>Dark</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {rows.map(({ name, light, dark }) => (
            <Table.Tr key={name}>
              <Table.Td>
                <Text size='xs' ff='monospace'>
                  {name}
                </Text>
              </Table.Td>
              <Table.Td>
                <Swatch value={light} base={palette.light.body} />
              </Table.Td>
              <Table.Td>
                <Swatch value={dark} base={palette.dark.body} />
              </Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Table.ScrollContainer>
  </Paper>
);

export const Colours: FunctionComponent = () => {
  const theme = useMantineTheme();

  const light = variables(palette.light);
  const dark = variables(palette.dark);

  return (
    <>
      <Swatches
        label='Variable'
        rows={Object.keys(light).map((name) => ({
          name,
          light: light[name],
          dark: dark[name]
        }))}
      />
      <Swatches
        label='Chart series'
        rows={palette.light.series.map((color, i) => ({
          name: String(i),
          light: color,
          dark: palette.dark.series[i]
        }))}
      />
      <Paper withBorder p='md'>
        <Stack gap={6}>
          {Object.entries(palette.colors).map(([name, shades]) => (
            <Group key={name} gap='sm' wrap='nowrap'>
              <Text size='xs' ff='monospace' w={64} className='shrink-0'>
                {name}
              </Text>
              <SimpleGrid cols={10} spacing={4} flex={1}>
                {shades.map((shade, i) => (
                  <Tooltip key={i} label={`${name}.${i} ${shade}`}>
                    <Box
                      h={24}
                      bg={shade}
                      bdrs='sm'
                      className='ring-1 ring-hover ring-inset'
                    />
                  </Tooltip>
                ))}
              </SimpleGrid>
            </Group>
          ))}
        </Stack>
        <Text size='xs' c='dimmed' mt='sm'>
          Filled colours use shade {getPrimaryShade(theme, 'light')} in light
          mode and {getPrimaryShade(theme, 'dark')} in dark.
        </Text>
      </Paper>
    </>
  );
};

export const Type: FunctionComponent = () => {
  const theme = useMantineTheme();

  const families = [
    { label: 'Body', family: theme.fontFamily },
    { label: 'Headings', family: theme.headings.fontFamily },
    { label: 'Monospace', family: theme.fontFamilyMonospace }
  ];

  return (
    <>
      <Paper withBorder p='md'>
        <SimpleGrid cols={{ base: 1, sm: 3 }} spacing='lg'>
          {families.map(({ label, family }) => (
            <Stack key={label} gap={4} miw={0}>
              <Text size='xs' fw={500} c='dimmed'>
                {label}
              </Text>
              <Text ff={family} fz='xl'>
                RowSurf
              </Text>
              <Text size='xs' c='dimmed' ff='monospace' truncate>
                {family}
              </Text>
            </Stack>
          ))}
        </SimpleGrid>
      </Paper>
      <Paper withBorder p='md'>
        <Stack gap='sm'>
          {Object.entries(theme.fontSizes).map(([size, value]) => (
            <Row key={size} label={`${size} · ${px(value)}`}>
              <Text size={size}>{sample}</Text>
            </Row>
          ))}
          <Divider />
          {([1, 2, 3, 4] as const).map((order) => (
            <Row
              key={order}
              label={`h${order} · ${px(
                theme.headings.sizes[`h${order}`].fontSize
              )}`}
            >
              <Title order={order}>Companies</Title>
            </Row>
          ))}
          <Divider />
          {Object.entries(theme.fontWeights).map(([name, weight]) => (
            <Row key={name} label={`${name} · ${weight}`}>
              <Text fw={weight}>{sample}</Text>
            </Row>
          ))}
        </Stack>
      </Paper>
      <Frame>
        <Example label='fw={500} · names'>
          <Text fw={500}>Companies</Text>
        </Example>
        <Example label='Title order={4} · modal titles'>
          <Title order={4}>Rename workspace</Title>
        </Example>
        <Example label="size='xs' fw={500} c='dimmed' · group labels">
          <Text size='xs' fw={500} c='dimmed'>
            Workspace
          </Text>
        </Example>
        <Example label='label and description'>
          <div>
            <Text fw={500}>Name</Text>
            <Text c='dimmed'>RowSurf</Text>
          </div>
        </Example>
        <Example label="ff='monospace' · scores">
          <Text ff='monospace'>01 · 86%</Text>
        </Example>
      </Frame>
    </>
  );
};

export const Shape: FunctionComponent = () => {
  const theme = useMantineTheme();

  return (
    <>
      <Frame>
        {Object.entries(theme.radius).map(([name, value]) => (
          <Example key={name} label={`rounded-${name} · ${px(value)}`}>
            <Box
              w={64}
              h={40}
              bdrs={name}
              className='border border-border bg-surface'
            />
          </Example>
        ))}
      </Frame>
      <Paper withBorder p='md'>
        <Stack gap='xs'>
          {Object.entries(theme.spacing).map(([name, value]) => (
            <Row key={name} label={`${name} · ${px(value)}`}>
              <Box h={12} w={value} bdrs='xs' className='bg-primary' />
            </Row>
          ))}
        </Stack>
      </Paper>
      <Frame>
        {Object.keys(theme.shadows).map((name) => (
          <Example key={name} label={name}>
            <Paper w={80} h={56} withBorder shadow={name} />
          </Example>
        ))}
      </Frame>
    </>
  );
};

export const Surfaces: FunctionComponent = () => (
  <>
    <Frame>
      <Example label='bg-body · content'>
        <Box
          w={120}
          h={56}
          bdrs='md'
          className='border border-border bg-body'
        />
      </Example>
      <Example label='bg-surface · chrome'>
        <Box
          w={120}
          h={56}
          bdrs='md'
          className='border border-border bg-surface'
        />
      </Example>
      <Example label='bg-hover · hover and active'>
        <Box
          w={120}
          h={56}
          bdrs='md'
          className='border border-border bg-hover'
        />
      </Example>
      <Example label='hover:tint · hover over its own background'>
        <Box
          w={120}
          h={56}
          bdrs='md'
          className='border border-border bg-surface hover:tint'
        />
      </Example>
    </Frame>
    <Paper withBorder className='flex overflow-hidden'>
      <Box w={240} p={6} className='shrink-0 bg-surface'>
        <Stack gap={2}>
          <NavItem icon={IconNotes} label='AI context' />
          <NavItem icon={IconSettings} label='Settings' />
          <NavItem icon={IconTable} label='Companies' active />
        </Stack>
      </Box>
      <Box flex={1} miw={0} className='border-l border-border'>
        <Group
          h={40}
          px={6}
          gap={4}
          wrap='nowrap'
          className='border-b border-border'
        >
          <ActionIcon aria-label='Toggle sidebar'>
            <IconLayoutSidebar size={16} />
          </ActionIcon>
          <Text>Companies</Text>
        </Group>
        <Text c='dimmed' p='md'>
          The nav and header as the shell draws them.
        </Text>
      </Box>
    </Paper>
  </>
);

export const Icons: FunctionComponent = () => (
  <Frame>
    {icons.map(({ size, use }) => (
      <Example key={size} label={`${size} · ${use}`}>
        <IconSparkles size={size} />
      </Example>
    ))}
  </Frame>
);
