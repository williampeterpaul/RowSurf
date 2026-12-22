import type Field from '@/shared/entities/field';
import type { Row } from '@/shared/entities/row';
import { controls } from '@/shared/fields/controls';

export type Column = {
  header: string;
  value: (row: Row) => unknown;
};

const system: Record<string, Column> = {
  added: {
    header: 'Added',
    value: ({ createdAt }) => createdAt
  },
  updated: {
    header: 'Updated',
    value: ({ updatedAt }) => updatedAt
  },
  'item.id': {
    header: 'Row ID',
    value: ({ item }) => item.id
  }
};

const resolve = (
  id: string,
  fields: Pick<Field, 'id' | 'name' | 'control' | 'metadata'>[]
): Column | undefined => {
  const field = fields.find((field) => `field-${field.id}` === id);

  return field
    ? {
        header: field.name,
        value: (row) =>
          controls[field.control].display(
            row.cells.find((cell) => cell.field === field.id)?.value ?? null,
            field.metadata
          )
      }
    : system[id];
};

export const columnsExport = { system, resolve };
