import {
  Accordion,
  ActionIcon,
  AppShell,
  Autocomplete,
  Badge,
  Button,
  Card,
  Checkbox,
  CloseButton,
  Code,
  Collapse,
  Combobox,
  createTheme,
  CSSVariablesResolver,
  Divider,
  Input,
  InputWrapper,
  Menu,
  Modal,
  MultiSelect,
  NavLink,
  Notification,
  Paper,
  Pill,
  PillsInputField,
  Popover,
  rem,
  ScrollArea,
  SegmentedControl,
  Select,
  Switch,
  Table,
  TableScrollContainer,
  TagsInput,
  Textarea,
  Title,
  Tooltip
} from '@mantine/core';
import { Notifications } from '@mantine/notifications';
import { Spotlight, SpotlightRoot } from '@mantine/spotlight';

import { palette, type Scheme } from './palettes';

// App colors come from the active palette in ./palettes. They're set here, as
// Mantine's injected variables outrank any stylesheet rule.

export const variables = (scheme: Scheme): Record<string, string> => ({
  '--mantine-color-text': scheme.text,
  '--mantine-color-bright': scheme.text,
  '--mantine-color-default-color': scheme.text,
  '--mantine-color-gray-light-color': scheme.text,
  '--mantine-color-gray-light-hover': scheme.hover,
  '--mantine-color-dimmed': scheme.dimmed,
  '--mantine-color-body': scheme.body,
  '--mantine-color-default': scheme.default,
  '--mantine-color-default-hover': scheme.defaultHover,
  '--app-border-color': scheme.border,
  '--app-surface-color': scheme.surface,
  '--app-nav-color': scheme.navText,
  '--app-hover-color': scheme.hover,
  '--app-scrollbar-color': scheme.scrollbar,
  '--app-scrollbar-hover-color': scheme.scrollbarHover,
  '--app-blue': scheme.series[0],
  '--app-orange': scheme.series[1],
  '--app-teal': scheme.series[2],
  '--app-violet': scheme.series[6],
  '--app-red': scheme.series[7]
});

const options = {
  option:
    'truncate text-sm contain-inline-size not-data-combobox-selected:hover:bg-hover *:truncate',
  group:
    'not-first:mt-1 not-first:border-t not-first:border-border not-first:pt-1',
  groupLabel: 'text-xs after:hidden'
};

const overlay = { backgroundOpacity: 0.35 };

export const resolver: CSSVariablesResolver = (theme) => ({
  variables: {},
  light: variables(theme.other.palette.light),
  dark: {
    ...variables(theme.other.palette.dark),
    '--mantine-color-disabled': 'var(--mantine-color-dark-5)',
    '--mantine-color-error': 'var(--mantine-color-red-text)'
  }
});

export const theme = createTheme({
  primaryColor: 'primary',
  white: palette.white,
  black: palette.black,
  autoContrast: palette.autoContrast,
  colors: palette.colors,
  other: { palette },
  defaultRadius: 'md',
  radius: { md: rem(6) },
  focusRing: 'never',
  cursorType: 'default',
  fontFamily: "'Inter Variable', sans-serif",
  fontWeights: { medium: '500' },
  fontSizes: {
    xs: rem(12),
    sm: rem(13),
    md: rem(13),
    lg: rem(16),
    xl: rem(20)
  },
  headings: {
    fontFamily: "'Plus Jakarta Sans', sans-serif",
    sizes: {
      h1: { fontSize: rem(24) },
      h2: { fontSize: rem(20) },
      h3: { fontSize: rem(16) },
      h4: { fontSize: rem(16) }
    }
  },
  components: {
    Badge: Badge.extend({
      defaultProps: { variant: 'light', size: 'sm' },
      styles: {
        root: {
          fontSize: 'var(--mantine-font-size-xs)',
          fontFamily: 'var(--mantine-font-family-monospace)',
          fontWeight: 500,
          textTransform: 'none'
        }
      }
    }),
    AppShell: AppShell.extend({
      styles: {
        root: { '--app-shell-border-color': 'var(--app-border-color)' }
      }
    }),
    Paper: Paper.extend({
      styles: { root: { '--paper-border-color': 'var(--app-border-color)' } }
    }),
    Code: Code.extend({
      styles: { root: { '--code-bg': 'var(--app-surface-color)' } }
    }),
    Title: Title.extend({
      styles: { root: { letterSpacing: '-0.02em' } }
    }),
    Card: Card.extend({
      defaultProps: { withBorder: true },
      styles: { root: { '--paper-border-color': 'var(--app-border-color)' } }
    }),
    ActionIcon: ActionIcon.extend({
      defaultProps: { variant: 'subtle', color: 'gray', size: 26 },
      classNames: { root: 'aria-expanded:bg-hover' }
    }),
    // Every control is 26px tall.
    Button: Button.extend({
      defaultProps: { size: 'xs' },
      classNames: {
        root: 'text-sm',
        section: 'data-[position=left]:me-1.5 data-[position=right]:ms-1.5'
      },
      styles: {
        root: {
          '--button-height-xs': rem(26),
          '--button-padding-x-xs': rem(10)
        }
      }
    }),
    Divider: Divider.extend({
      defaultProps: { color: 'var(--app-border-color)' }
    }),
    Table: Table.extend({
      defaultProps: {
        borderColor: 'var(--app-border-color)',
        highlightOnHoverColor: 'var(--app-hover-color)'
      },
      styles: {
        th: { fontWeight: 400, color: 'var(--mantine-color-dimmed)' }
      }
    }),
    TableScrollContainer: TableScrollContainer.extend({
      defaultProps: { scrollAreaProps: { offsetScrollbars: false } }
    }),
    ScrollArea: ScrollArea.extend({
      defaultProps: { scrollbarSize: 6 },
      classNames: {
        scrollbar: 'group/scrollbar hover:bg-transparent',
        thumb:
          'bg-(--app-scrollbar-color) group-hover/scrollbar:bg-(--app-scrollbar-hover-color)'
      }
    }),
    Menu: Menu.extend({
      defaultProps: {
        clickOutsideEvents: ['pointerdown', 'keydown'],
        // A right-click on a context menu's target stops short of the document, so only capture sees it.
        clickOutsideCapture: true
      },
      classNames: {
        divider: 'border-border',
        item: 'px-2 py-1',
        itemLabel: 'truncate',
        label: 'px-2 py-1'
      },
      styles: { dropdown: { '--menu-item-hover': 'var(--app-hover-color)' } }
    }),
    Popover: Popover.extend({
      defaultProps: {
        shadow: 'md',
        transitionProps: { duration: 0 },
        // The grid cancels a press on it, so no mousedown follows to close on.
        clickOutsideEvents: ['pointerdown']
      }
    }),
    Tooltip: Tooltip.extend({
      defaultProps: { transitionProps: { duration: 0 } }
    }),
    Collapse: Collapse.extend({
      defaultProps: { transitionDuration: 0 }
    }),
    Notifications: Notifications.extend({
      defaultProps: {
        transitionDuration: 0,
        containerWidth: 320,
        position: 'top-center'
      }
    }),
    Notification: Notification.extend({
      defaultProps: { withBorder: true, loaderProps: { size: 16 } },
      styles: { root: { boxShadow: 'var(--mantine-shadow-md)' } },
      classNames: {
        root: 'ps-3 before:static before:ms-1 before:me-4 before:size-2 before:rounded-full',
        loader: 'me-3',
        title: 'text-text',
        description: 'text-text select-text data-with-title:text-dimmed'
      }
    }),
    Pill: Pill.extend({
      classNames: { root: 'text-xs text-text' }
    }),
    Modal: Modal.extend({
      defaultProps: {
        overlayProps: overlay,
        transitionProps: { duration: 0 },
        // Out of the tab order, so the modal opens on its first field.
        closeButtonProps: { 'aria-label': 'Close', tabIndex: -1 },
        returnFocus: false
      },
      styles: {
        title: {
          fontFamily: 'var(--mantine-font-family-headings)',
          letterSpacing: '-0.02em',
          fontSize: 'var(--mantine-h4-font-size)',
          fontWeight: 'var(--mantine-h4-font-weight)',
          lineHeight: 'var(--mantine-h4-line-height)'
        }
      }
    }),
    Spotlight: Spotlight.extend({
      classNames: {
        action:
          'py-1 not-data-selected:hover:bg-hover data-selected:bg-hover data-selected:text-inherit data-selected:[--action-description-color:var(--mantine-color-dimmed)]',
        actionLabel: 'text-sm',
        actionsGroup:
          'before:content-(--spotlight-label) before:normal-case before:font-(--mantine-font-weight-medium)',
        actionsList: 'border-border',
        footer: 'border-border'
      }
    }),
    SpotlightRoot: SpotlightRoot.extend({
      defaultProps: {
        overlayProps: overlay,
        returnFocus: false,
        transitionProps: { duration: 0 }
      }
    }),
    NavLink: NavLink.extend({
      classNames: {
        root: 'cursor-default not-data-active:hover:bg-hover'
      },
      styles: {
        root: {
          '--nl-bg': 'var(--app-hover-color)',
          '--nl-hover': 'var(--app-hover-color)',
          '--nl-color': 'inherit'
        }
      }
    }),
    // Labels and what's typed are the app's text size, whatever the control's.
    Input: Input.extend({
      defaultProps: { size: 'xs' },
      classNames: { input: 'text-sm' },
      styles: {
        wrapper: {
          '--input-height-xs': rem(26),
          '--input-padding-y-xs': rem(3)
        }
      }
    }),
    Textarea: Textarea.extend({
      classNames: { input: 'leading-4.5' }
    }),
    Checkbox: Checkbox.extend({
      defaultProps: { size: 'xs' },
      classNames: { label: 'text-sm' }
    }),
    Switch: Switch.extend({
      defaultProps: { size: 'xs' },
      classNames: { label: 'text-sm' }
    }),
    // As tall as the pills beside it, or its line of text makes the input taller than the rest.
    PillsInputField: PillsInputField.extend({
      classNames: { field: 'h-4.5' }
    }),
    InputWrapper: InputWrapper.extend({
      classNames: {
        label: 'text-sm',
        description: 'text-xs',
        error: 'text-xs'
      },
      styles: {
        label: { marginBottom: rem(8) },
        error: { marginTop: 'calc(var(--mantine-spacing-xs) / 2)' }
      }
    }),
    // Options read as a menu's items do: one line cut off with an ellipsis, a plain label, and a divider between groups rather than a line beside each label.
    Select: Select.extend({
      defaultProps: { allowDeselect: false },
      classNames: options
    }),
    MultiSelect: MultiSelect.extend({
      classNames: options
    }),
    Autocomplete: Autocomplete.extend({
      classNames: options
    }),
    TagsInput: TagsInput.extend({
      classNames: options
    }),
    // Outside a portal, so a click on an option doesn't close the popover its input is in.
    Combobox: Combobox.extend({
      defaultProps: { size: 'xs', withinPortal: false },
      classNames: options
    }),
    Accordion: Accordion.extend({
      defaultProps: { transitionDuration: 0 },
      classNames: { control: 'hover:bg-hover' }
    }),
    CloseButton: CloseButton.extend({
      defaultProps: { size: 26 },
      classNames: {
        root: 'text-text not-disabled:hover:bg-hover'
      }
    }),
    SegmentedControl: SegmentedControl.extend({
      defaultProps: { size: 'xs', withItemsBorders: false },
      classNames: {
        root: 'p-0.5',
        indicator: 'rounded-sm',
        label:
          'px-2 py-px text-sm leading-5 not-data-active:not-data-disabled:hover:text-text'
      },
      styles: { root: { '--sc-label-color': 'var(--mantine-color-text)' } }
    })
  }
});
