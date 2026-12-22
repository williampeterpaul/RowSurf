import {
  IconAlertTriangle,
  IconChevronDown,
  IconCircleCheck,
  IconCircleMinus,
  IconPlayerPlay,
  IconRefresh,
  type TablerIcon
} from '@tabler/icons-react';
import {
  GridCellKind,
  blend,
  interpolateColors,
  type GridCell,
  type SpriteMap
} from '@glideapps/glide-data-grid';

import { ui } from '@/renderer/partials/sections/table/fields/editors';

/** A row's, and the header's. */
export const rowHeight = 32;

/** The icons the canvas draws, by name: each column type's, then those of a header and a run. */
export const icons: Record<string, TablerIcon> = {
  ...Object.fromEntries(
    Object.entries(ui).map(([type, { icon }]) => [type, icon])
  ),
  auto: IconRefresh,
  menu: IconChevronDown,
  error: IconAlertTriangle,
  done: IconCircleCheck,
  skipped: IconCircleMinus,
  run: IconPlayerPlay
};

// Space ticks a row, as Cmd+A picks them all and Escape clears them, the page's own keys, and F2 opens a cell as
// Enter does. Delete is the grid's own, as cutting would be, which clears only what a key typed would change.
export const keybindings = {
  activateCell: ' |Enter|shift+Enter|F2',
  selectRow: ' ',
  selectAll: false,
  clear: false,
  delete: false,
  cut: false
};

export const markers = {
  kind: 'checkbox-visible',
  width: 40,
  headerDisabled: true
} as const;

/** The grid's colours, fonts and icons, read from the page's as its colour scheme sets them. */
export const gridTheme = (element: HTMLElement) => {
  const style = getComputedStyle(element);
  const color = (name: string) => style.getPropertyValue(name).trim();
  const text = color('--mantine-color-text');
  const dimmed = color('--mantine-color-dimmed');
  const surface = color('--app-surface-color');
  const border = color('--app-border-color');
  const hover = color('--app-hover-color');
  const primary = color('--mantine-primary-color-filled');
  const primaryLight = color('--mantine-primary-color-light');
  const blue = color('--app-blue');
  const red = color('--mantine-color-red-text');
  const teal = color('--app-teal');
  // Icons in colours of their own; the rest are the header's.
  const iconColors: Record<string, string> = {
    error: red,
    done: teal,
    skipped: text,
    run: text,
    menu: text
  };

  return {
    grid: {
      accentColor: primary,
      accentFg: color('--mantine-color-white'),
      accentLight: primaryLight,
      bgSearchResult: primaryLight,
      textDark: text,
      textMedium: dimmed,
      textLight: dimmed,
      textHeader: dimmed,
      bgIconHeader: dimmed,
      fgIconHeader: dimmed,
      bgCell: color('--mantine-color-body'),
      bgHeader: surface,
      bgHeaderHasFocus: surface,
      bgHeaderHovered: blend(hover, surface),
      borderColor: border,
      horizontalBorderColor: border,
      headerBottomBorderColor: border,
      linkColor: color('--mantine-color-anchor'),
      fontFamily: style.fontFamily,
      baseFontStyle: '13px',
      headerFontStyle: '500 13px',
      editorFontSize: '13px',
      headerIconSize: 14,
      cellHorizontalPadding: 10,
      checkboxMaxSize: 16
    },
    colors: {
      red,
      teal,
      placeholder: color('--mantine-color-placeholder'),
      border: color('--mantine-color-default-border'),
      primary,
      hover,
      score: [interpolateColors('white', blue, 0.6), blue] as [string, string],
      mono: color('--mantine-font-family-monospace')
    },
    // A row under the pointer, over the cells' own colour.
    hover: { bgCell: hover },
    sprites: Object.fromEntries(
      [...element.querySelectorAll<SVGElement>('[data-sprite]')].map((svg) => {
        const name = svg.dataset.sprite ?? '';

        return [
          name,
          ({ fgColor }) =>
            svg.outerHTML.replaceAll(
              'currentColor',
              iconColors[name] ?? fgColor
            )
        ];
      })
    ) as SpriteMap
  };
};

export type GridTheme = ReturnType<typeof gridTheme>;

/** A cell whose row hasn't come yet: a bar most of its column wide, as the page's skeletons are. */
export const cellSkeleton = (width: number): GridCell => ({
  kind: GridCellKind.Loading,
  allowOverlay: false,
  skeletonWidth: (width - 20) * 0.7,
  skeletonHeight: 10
});
