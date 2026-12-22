import { DEFAULT_THEME } from '@mantine/core';

import type { Palette } from '.';

const mantine: Palette = {
  white: '#ffffff',
  black: '#000000',
  autoContrast: false,
  colors: {
    ...DEFAULT_THEME.colors,
    primary: DEFAULT_THEME.colors.blue
  },
  light: {
    text: '#000000',
    dimmed: '#868e96',
    body: '#ffffff',
    default: '#ffffff',
    defaultHover: '#f1f3f5',
    surface: '#f8f9fa',
    border: '#e9ecef',
    navText: '#495057',
    hover: '#f1f3f5',
    scrollbar: '#dee2e6',
    scrollbarHover: '#ced4da',
    series: [
      '#2a78d6',
      '#eb6834',
      '#1baf7a',
      '#eda100',
      '#e87ba4',
      '#008300',
      '#6250d6',
      '#e34948'
    ]
  },
  dark: {
    text: '#c9c9c9',
    dimmed: '#828282',
    body: '#242424',
    default: '#2e2e2e',
    defaultHover: '#3b3b3b',
    surface: '#2e2e2e',
    border: '#424242',
    navText: '#b8b8b8',
    hover: '#3b3b3b',
    scrollbar: '#424242',
    scrollbarHover: '#696969',
    series: [
      '#3987e5',
      '#d95926',
      '#199e70',
      '#c98500',
      '#d55181',
      '#008300',
      '#9085e9',
      '#e66767'
    ]
  }
};

export default mantine;
