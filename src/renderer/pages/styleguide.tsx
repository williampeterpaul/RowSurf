import { FunctionComponent } from 'react';
import {
  Anchor,
  Container,
  Group,
  SegmentedControl,
  Stack,
  Text,
  Title,
  useMantineColorScheme
} from '@mantine/core';
import { IconDeviceDesktop, IconMoon, IconSun } from '@tabler/icons-react';

import Rules from '@/renderer/partials/sections/styleguide/rules';
import {
  Colours,
  Icons,
  Shape,
  Surfaces,
  Type
} from '@/renderer/partials/sections/styleguide/foundations';
import {
  Buttons,
  Inputs,
  Toolbar
} from '@/renderer/partials/sections/styleguide/controls';
import { Lists } from '@/renderer/partials/sections/styleguide/lists';
import {
  Display,
  Overlays
} from '@/renderer/partials/sections/styleguide/overlays';
import {
  anchor,
  Section
} from '@/renderer/partials/sections/styleguide/shared';

const sections = [
  {
    title: 'Rules',
    description:
      'What keeps the app consistent. Check these before reaching for anything new.',
    body: Rules
  },
  {
    title: 'Colours',
    description:
      'The variables the theme sets for each scheme, from the active palette in theme/palettes.',
    body: Colours
  },
  {
    title: 'Typography',
    description:
      'Families, sizes and weights from the theme, and the roles text plays.',
    body: Type
  },
  {
    title: 'Shape, space and depth',
    description:
      "Radius, spacing and shadow scales from the theme. Tailwind's radii are these.",
    body: Shape
  },
  {
    title: 'Surfaces and layout',
    description:
      'Content on the body, chrome on the surface, and one border and hover colour throughout.',
    body: Surfaces
  },
  {
    title: 'Icons',
    description: 'Tabler icons at stroke 1.5, in two sizes.',
    body: Icons
  },
  {
    title: 'Buttons',
    description:
      'Filled for the action, default for everything else. In a bar, neither.',
    body: Buttons
  },
  {
    title: 'Inputs',
    description:
      'As tall as a button, with their label above at weight 500. A name is edited in place.',
    body: Inputs
  },
  {
    title: 'Toolbar',
    description:
      'The bar above a grid. Its controls have no boxes, and fill under the pointer or while open.',
    body: Toolbar
  },
  {
    title: 'Menus, popovers and modals',
    description:
      'Floating layers share one shadow. Modals and popover forms each have one footer layout.',
    body: Overlays
  },
  {
    title: 'Lists',
    description: 'List holds the rows of a settings page.',
    body: Lists
  },
  {
    title: 'Display',
    description: 'Badges, scores and the states in between.',
    body: Display
  }
];

const Page: FunctionComponent = () => {
  const { colorScheme, setColorScheme } = useMantineColorScheme();

  return (
    <Container size={1100} py={48}>
      <title>Style guide - RowSurf</title>

      <Stack gap={56}>
        <Stack gap='md'>
          <Group justify='space-between' align='flex-start' wrap='nowrap'>
            <div>
              <Title order={2}>Style guide</Title>
              <Text c='dimmed'>
                The tokens, components and conventions the app is built from.
                Only served in development.
              </Text>
            </div>
            <SegmentedControl
              value={colorScheme}
              onChange={(value) =>
                setColorScheme(value as 'light' | 'dark' | 'auto')
              }
              data={[
                {
                  value: 'auto',
                  label: <IconDeviceDesktop size={16} aria-label='System' />
                },
                {
                  value: 'light',
                  label: <IconSun size={16} aria-label='Light' />
                },
                {
                  value: 'dark',
                  label: <IconMoon size={16} aria-label='Dark' />
                }
              ]}
            />
          </Group>
          <Group gap='md'>
            {sections.map(({ title }) => (
              <Anchor
                key={title}
                href={`#${anchor(title)}`}
                size='sm'
                c='dimmed'
              >
                {title}
              </Anchor>
            ))}
          </Group>
        </Stack>
        {sections.map(({ title, description, body: Body }) => (
          <Section key={title} title={title} description={description}>
            <Body />
          </Section>
        ))}
      </Stack>
    </Container>
  );
};

export default Page;
