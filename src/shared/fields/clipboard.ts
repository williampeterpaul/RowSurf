import type { Scalar } from '@/shared/entities/cell';
import type Field from '@/shared/entities/field';

const valuesTrue = ['yes', 'y', 'true', '1', 'x', '✓', '✔', 'checked'];
const valuesFalse = ['no', 'n', 'false', '0', 'unchecked'];

/** A pasted cell as a column of `control` holds it: none for a blank, undefined for what it can't hold, so that cell is left be. */
const read = (
  { control, metadata }: Pick<Field, 'control' | 'metadata'>,
  text: string
): Scalar | undefined => {
  const value = text.trim();
  if (!value) return null;

  switch (control) {
    case 'text':
      return value.slice(0, 2000);
    case 'number': {
      const number = Number(value.replace(/[,\s]/g, ''));
      return Number.isFinite(number) ? number : undefined;
    }
    case 'boolean': {
      const key = value.toLowerCase();
      return valuesTrue.includes(key)
        ? true
        : valuesFalse.includes(key)
        ? false
        : undefined;
    }
    case 'select':
      return ((metadata.options as string[] | undefined) ?? []).find(
        (option) => option.toLowerCase() === value.toLowerCase()
      );
  }
};

/** A cell's value as copied text: a list joined, anything without a text of its own left out. */
const text = (value: unknown): string | undefined =>
  value == null
    ? ''
    : Array.isArray(value)
    ? value.join(', ')
    : typeof value === 'object'
    ? undefined
    : String(value);

export const clipboard = { read, text };
