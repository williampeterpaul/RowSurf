import type { MantineColorsTuple } from '@mantine/core';

import anuppuccin from './anuppuccin';
import blueTopaz from './blue-topaz';
import mantine from './mantine';

export type Scheme = {
  text: string;
  dimmed: string;
  body: string;
  default: string;
  defaultHover: string;
  surface: string;
  border: string;
  navText: string;
  hover: string;
  scrollbar: string;
  scrollbarHover: string;
  series: string[];
};

export type Palette = {
  white: string;
  black: string;
  autoContrast: boolean;
  colors: Record<
    | 'dark'
    | 'gray'
    | 'red'
    | 'pink'
    | 'grape'
    | 'violet'
    | 'indigo'
    | 'blue'
    | 'cyan'
    | 'teal'
    | 'green'
    | 'lime'
    | 'yellow'
    | 'orange'
    | 'primary',
    MantineColorsTuple
  >;
  light: Scheme;
  dark: Scheme;
};

const palettes = { mantine, anuppuccin, blueTopaz };

export const palette = palettes.anuppuccin;
