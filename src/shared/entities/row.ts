import type Cell from './cell';
import type { Value } from './cell';
import type Field from './field';
import type Item from './item';

/** A table's row by its item, changed when it or a cell last was, with its cells' state, value and error. */
export type Row = {
  id: number;
  item: Pick<Item, 'id'>;
  cells: (Pick<Cell, 'state' | 'error'> & {
    field: Field['id'];
    value: Value;
  })[];
  createdAt: Date;
  updatedAt: Date;
};
