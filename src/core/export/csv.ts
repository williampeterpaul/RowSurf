import { prompt } from '@/shared/fields/prompt';
import type { Row } from '@/shared/entities/row';

import type { Column } from '@/shared/export/columns';

const patternFormula = /^[=+\-@\t\r]/;
const patternQuote = /[",\r\n]/;

const escape = (value: unknown): string => {
  const text = prompt.format(value);
  const cell =
    typeof value === 'string' && patternFormula.test(text) ? `'${text}` : text;

  return patternQuote.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell;
};

const format = (columns: Column[], rows: Row[]): string =>
  `\uFEFF${[
    columns.map(({ header }) => escape(header)).join(','),
    ...rows.map((row) =>
      columns.map(({ value }) => escape(value(row))).join(',')
    )
  ].join('\r\n')}\r\n`;

export const csv = { format };
