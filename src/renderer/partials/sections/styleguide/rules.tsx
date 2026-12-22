import { FunctionComponent } from 'react';
import { SimpleGrid, Stack, Text } from '@mantine/core';

import Markdown from '@/renderer/components/markdown';

const groups = [
  {
    label: 'Sizing',
    rules: [
      'Every control is 26px tall: buttons, inputs, selects and segmented controls, in bars, forms, settings and dialogs alike. The theme sets it, so a control needs no `size`.',
      "A button in a bar is a `ToolbarButton`, with no fill until it's hovered or its menu is open, and an input in one is `variant='unstyled'`.",
      "`ActionIcon` is 26px with a 16px icon, or `sm` (22px, 14px icon) inside a row. One joined to an input is `variant='default'`.",
      'A list’s rows are 26px in the nav, 28px in menus, selects and the command palette, and 32px in the grid.',
      'Icons are Tabler at stroke 1.5: 16px on their own and in the nav, 14px beside text in buttons, menus, inputs and tabs.'
    ]
  },
  {
    label: 'Type',
    rules: [
      "Text is Inter at 13px, in every control as well. 12px (`size='xs'`) is only for what supports it: group labels, hints, errors, pills and badges. Secondary text is `c='dimmed'`.",
      "Emphasis is weight 500 (`fw={500}`). Mantine's medium is set to 500, so buttons and labels match.",
      "Group labels are `size='xs' fw={500} c='dimmed'` in sentence case: nav groups, settings groups, menu labels and the command palette.",
      'Titles use the heading font, Plus Jakarta Sans at 700. Modal titles are 16px. A title in a bar is plain text at weight 500, as a tab’s is.',
      "Scores, percentages and step numbers use `ff='monospace'`, as badges do from the theme. Counts go through `toLocaleString()`, relative dates through `fromNow()`.",
      'Copy is sentence case, badges included, and the product is RowSurf.'
    ]
  },
  {
    label: 'Colour and surfaces',
    rules: [
      "Never hard-code a colour. Tailwind's palette is switched off and its colours are the theme's: `body`, `surface`, `border`, `hover`, `text`, `dimmed` and `primary`, as in `bg-surface` or `text-dimmed`. A new colour becomes a scheme token in `theme/palettes`, mapped in `variables()` and, for Tailwind, in `globals.css`.",
      'Content sits on `bg-body`. Sidebars and side navs use `bg-surface`.',
      'Every border is `border-border`, or `withBorder` and `Divider` in Mantine, inside dropdowns too. A dropdown’s edge matches the lines inside it: the border colour in light mode, and dark-4 in dark mode, where the dropdown itself is drawn in the border colour. `globals.css` sets both.',
      'Every hover and active fill is `bg-hover`. Over an element with its own background, use `hover:tint`, which lays the hover colour over it.',
      'Status and chart colours come from the series: `--app-blue`, `--app-orange`, `--app-teal` and `--app-red`. A glyph on one of them is `text-body`, which reads in both schemes.',
      "Never use `gray-0` as a fill: in this palette it's the page colour in light mode. Mantine's own `gray-0` fills are remapped to the surface: `Code` in the theme, and markdown's code in `globals.css`."
    ]
  },
  {
    label: 'Shape and depth',
    rules: [
      "Tailwind's radii are Mantine's. Everything with a fill or a border is `rounded-md`, the default 6px, nav items and tabs included.",
      "Menus, popovers and select dropdowns get `shadow='md'` from the theme, so don't set it per component. A Paper floating over content, like the selection bar, sets its own.",
      'There are no transitions; the theme turns them off.'
    ]
  },
  {
    label: 'Desktop',
    rules: [
      'The pointer stays an arrow over buttons, rows and tabs. Only a link that leaves the app shows the hand. The theme and `globals.css` set both, so never add `cursor-pointer`.',
      "The interface's own text doesn't select. Mark text worth copying, such as a cell's value or an error, with `select-text`. Inputs and markdown select already.",
      'An action with a shortcut sits in the menu bar too (`src/main/menu.ts`), which sends it to the window. The window remembers its size and place.',
      "An icon-only button has an `aria-label`. In the title bar it's an `IconButton`, whose tooltip has the same words and its shortcut. `Shortcut` draws an action's keys beside its name, with `useMod()` for ⌘ or Ctrl: ⌘K, with no plus sign.",
      'One control per action on screen. New table is the plus beside the tabs, and otherwise only in menus and empty states.'
    ]
  },
  {
    label: 'Patterns',
    rules: [
      "A name is edited where it's shown, with `NameInput`: Enter or leaving it saves, and Escape puts it back. Longer text saves as it's typed. Neither has a Save button.",
      'Something new is made at once, untitled and ready to be named, as a table and a workspace are.',
      'A modal is only for what is submitted as a whole, such as connecting an account, or for confirming what can’t be undone.',
      "Modals end with Cancel on the left and the action on the right. Form and step modals put the body in a Stack (`gap='sm' px='md' pb='md'`), then a Divider and a footer Group (`justify='space-between' p='md'`), as `ConnectorModal` does.",
      "Popover forms end in a footer Group (`justify='flex-end' gap='xs' p='xs'`) with a top border: Cancel, then the action.",
      "Deletes happen at once, with no confirm dialog, except a workspace's, which asks with `confirm.open`, as running a column on many rows does. In a settings row a destructive button is `variant='default' c='red'`, without the red while disabled; in a menu it's `color='red'`. An icon button stays gray like any other.",
      'Icons in buttons are 14px: a `leftSection` on page and toolbar actions, a right arrow on Continue.',
      "Dropdowns that list fields, like Filters, Sort, Columns and a column's inputs, put the table's own Columns first, then AI context or the row's own fields.",
      'Menu items and select options keep to one line, cut off with an ellipsis. The theme truncates them, as `Item` does in a Popover, so a label needs no `truncate` of its own.',
      "A select keeps a value once it has one, unless it's `clearable`, and its dropdown is outside a portal, so picking an option doesn't close the popover it's in. The theme sets both.",
      'A settings page is a `Pane`: its title and a `ToolbarButton` for what it adds in the bar, then a `List`. Something with a page of its own, like an AI context entry, opens in the same pane with a back arrow.',
      'In a `List`, a leading icon sits in an `IconTile`, a click on a row opens it, and a `RowMenu` at its end holds the rest. An error is a red line under the row it belongs to.',
      'The dots at the end of any row, in the nav and beside an account too, are a `RowMenu`, and each of its items has an icon.',
      'Detail views are a popover anchored to what was clicked, not a side panel. Keep them minimal: no decorative banners, boxed stats or icons on buttons; counts go in a dimmed line.',
      "Empty states are a dimmed sentence, with an inline `Anchor` when there's a next step.",
      'The grid keeps its counts in its bottom-right corner: `bg-surface`, a top and left border, and a rounded top-left corner.',
      "Errors go to `notify.error`, except a mutation's, which shows by itself; long work shows a `loading` notification."
    ]
  },
  {
    label: 'Layout',
    rules: [
      "The shell has a 240px nav (44px collapsed), a 40px header with a tab for each open table, and a side panel the header opens: 420px wide, dragged between 320px and 800px. A table's page runs edge to edge: its toolbar, 40px like the header, sticks to the top above the grid, with no container or padding around them.",
      'Bars are padded 6px (`p-1.5`) with 4px between controls, and nav rows sit 2px apart.',
      "Only Mantine's breakpoints exist: use `hiddenFrom`, `visibleFrom` and `theme.breakpoints`. The nav docks from `sm`. For a component's own width, use container queries such as `@min-[40em]:`."
    ]
  },
  {
    label: 'Exceptions',
    rules: ['The 404 page sits outside the app and uses larger controls.']
  }
];

const Rules: FunctionComponent = () => (
  <SimpleGrid cols={{ base: 1, md: 2 }} spacing='xl' verticalSpacing='lg'>
    {groups.map(({ label, rules }) => (
      <Stack key={label} gap={4}>
        <Text size='xs' fw={500} c='dimmed'>
          {label}
        </Text>
        <Markdown>{rules.map((rule) => `- ${rule}`).join('\n')}</Markdown>
      </Stack>
    ))}
  </SimpleGrid>
);

export default Rules;
