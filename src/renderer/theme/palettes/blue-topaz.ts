import { DEFAULT_THEME } from '@mantine/core';

import type { Palette } from '.';

const blueTopaz: Palette = {
  white: '#ffffff',
  black: '#0e0e0e',
  autoContrast: false,
  colors: {
    ...DEFAULT_THEME.colors,
    dark: [
      '#c6c6c6',
      '#b5b5b5',
      '#8a8a8a',
      '#6a6a6a',
      '#434343',
      '#373737',
      '#2b2b2b',
      '#202020',
      '#151515',
      '#0e0e0e'
    ],
    gray: [
      '#fcfcfc',
      '#f3f3f3',
      '#efefef',
      '#e6e6e6',
      '#dddddd',
      '#adadad',
      '#7f7f7f',
      '#5c5c5c',
      '#343434',
      '#0e0e0e'
    ],
    primary: [
      '#eef6fd',
      '#deeefb',
      '#bcdcf6',
      '#97c9f2',
      '#74b7ed',
      '#4ea3e8',
      '#2f93e4',
      '#2d8cd9',
      '#2d82cd',
      '#236eab'
    ]
  },
  light: {
    text: '#0e0e0e',
    dimmed: '#7f7f7f',
    body: '#ffffff',
    default: '#efefef',
    defaultHover: '#e6e6e6',
    surface: '#fcfcfc',
    border: '#dddddd',
    navText: '#5c5c5c',
    hover: 'rgb(47 147 228 / 0.1)',
    scrollbar: '#dcdcdcbe',
    scrollbarHover: '#c4c4c4',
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
    text: '#c6c6c6',
    dimmed: '#8a8a8a',
    body: '#202020',
    default: '#2b2b2b',
    defaultHover: '#373737',
    surface: '#151515',
    border: '#343434',
    navText: '#b5b5b5',
    hover: 'rgb(45 130 205 / 0.15)',
    scrollbar: '#3f3f3f7e',
    scrollbarHover: '#4d4d4d88',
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

export default blueTopaz;
