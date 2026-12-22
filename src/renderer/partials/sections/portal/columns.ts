import dayjs from '@/shared/time/dayjs';
import { columnsExport } from '@/shared/export/columns';
import type { FieldListed } from '@/core/services/fields';
import type { Row } from '@/shared/entities/row';
import type { Option } from '@/shared/registries/filters/members';

/** One of the grid's own columns: what it shows of a row, and whether it starts hidden or is only exported. */
type SystemColumn = {
  id: string;
  title: string;
  width: number;
  value: (row: Row) => string;
  hiddenByDefault?: boolean;
  exportOnly?: boolean;
};

/** The grid's own columns, after the table's. */
const list: SystemColumn[] = [
  {
    id: 'added',
    title: columnsExport.system.added.header,
    value: (row) => dayjs(row.createdAt).fromNow(),
    hiddenByDefault: true,
    width: 140
  },
  {
    id: 'updated',
    title: columnsExport.system.updated.header,
    value: (row) => dayjs(row.updatedAt).fromNow(),
    hiddenByDefault: true,
    width: 140
  },
  // Only exported, where nothing else would say which row it was.
  {
    id: 'item.id',
    title: columnsExport.system['item.id'].header,
    value: (row) => row.item.id,
    exportOnly: true,
    width: 200
  }
];

/** The columns hidden until shown from the columns menu, by id. */
const defaultHidden = list
  .filter((column) => column.hiddenByDefault)
  .map(({ id }) => id);

/** The columns that can be shown or hidden: the table's, then the row's own. */
const options = (fields: FieldListed[] = []): Option[] => [
  ...fields.map(({ id, name }) => ({ value: `field-${id}`, label: name })),
  ...list
    .filter(({ exportOnly }) => !exportOnly)
    .map(({ id, title }) => ({ value: id, label: title }))
];

export const systemColumns = { list, defaultHidden, options };
