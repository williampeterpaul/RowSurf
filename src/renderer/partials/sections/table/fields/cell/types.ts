import type { CustomCell } from '@glideapps/glide-data-grid';

import type { Value } from '@/shared/entities/cell';

/** How a cell draws: text, a link, a number, a checkbox, a score's bars, an outcome, properties to open, or where a run stands. */
export type CellVariant =
  | 'text'
  | 'link'
  | 'number'
  | 'check'
  | 'score'
  | 'outcome'
  | 'properties'
  | 'state'
  | 'error'
  | 'running';

/** A cell of the grid: what it draws, its value, and the text typed into it until it's saved. */
export type Cell = CustomCell<{
  kind: 'cell';
  variant: CellVariant;
  /** What it reads; none draws a dash. */
  text: string;
  value: Value;
  /** A value out of date, drawn faded. */
  stale?: boolean;
  /** Runs from a button at its right, which its text stops short of. */
  runnable?: boolean;
  /** A select's options, picked from a list. */
  options?: string[];
  input?: string;
}>;

/** The colours cells draw in beyond the grid's theme. */
export type Colors = {
  red: string;
  teal: string;
  placeholder: string;
  border: string;
  primary: string;
  hover: string;
  score: [low: string, high: string];
  mono: string;
};
