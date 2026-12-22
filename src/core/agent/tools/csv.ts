import { readFile, writeFile } from 'fs/promises';
import os from 'os';
import path from 'path';
import { z } from 'zod';

import { selection } from '@/shared/selection';
import { pick } from '@/shared/util';
import { columnsExport } from '@/shared/export/columns';
import { csv } from '@/core/export/csv';
import { clipboard } from '@/shared/fields/clipboard';
import { sheet } from '@/shared/import/sheet';
import { query } from '@/core/query/rows';
import { rows as where } from '@/core/query/where';
import { fields as fieldRecords } from '@/core/records/fields';
import { ref } from '@/shared/schema';
import fieldsService from '@/core/services/fields';
import service from '@/core/services/rows';
import tablesService from '@/core/services/tables';
import { defineTool } from './types';

const readSheet = async (file: string) =>
  sheet.read(new File([await readFile(file)], file));

const exportRows = defineTool({
  name: 'row_export',
  title: 'Export rows',
  description:
    "Save a table's rows to a CSV file in the user's Downloads folder, named for the table: the given rows, or every row that matches. The file has the table's columns, then each row's added and updated times and its ID. It never replaces a file: when the name is taken, it adds a number. Returns the file's path and how many rows it holds.",
  capability: 'read',

  input: where.extend({
    items: z
      .array(ref.row)
      .min(1)
      .max(selection.max)
      .optional()
      .describe('The rows to export; leave it out for every row that matches')
  }),

  async execute(db, scope, input) {
    query.verify(db, scope, input, input.table);

    const entity = tablesService.get(db, input.table, scope);
    const fields = fieldRecords.columns(db, input.table);
    const { data } = service.list(db, scope, input);
    const columns = [
      ...fields.map(({ id }) => `field-${id}`),
      ...Object.keys(columnsExport.system)
    ].flatMap((id) => columnsExport.resolve(id, fields) ?? []);
    const text = csv.format(columns, data);
    const base = entity.name.replace(/[\\/:*?"<>|]/g, '-');

    for (let index = 1; ; index++) {
      const file = path.join(
        os.homedir(),
        'Downloads',
        `${base}${index > 1 ? ` ${index}` : ''}.csv`
      );

      try {
        await writeFile(file, text, { flag: 'wx' });

        return { file, count: data.length };
      } catch (error: any) {
        if (error?.code !== 'EEXIST') throw error;
      }
    }
  }
});

const importRows = defineTool({
  name: 'row_import',
  title: 'Import rows',
  description: `Add rows to a table from a CSV, TSV or XLSX file on this computer, whose first line names the columns; of a workbook, it reads the first sheet. Each of the file's columns fills the table's column of that name, in any case, if it takes typed values, or else a new Manual column; a value its column can't hold, such as a word in a number column, is left out. The table's auto columns run on the rows, so it asks first above ${selection.confirm} rows. Returns how many rows it added, the column each of the file's columns filled, and how many values didn't fit their columns.`,
  capability: 'write',

  input: z.object({
    id: ref.table.describe(
      'The table to add them to, by its ID from table_list'
    ),
    file: z
      .string()
      .regex(sheet.pattern, 'A CSV, TSV or XLSX file')
      .describe('The file, by its full path, as row_export gives it')
  }),

  async preview(db, scope, { file }) {
    const { lines } = await readSheet(file);

    return lines.length > selection.confirm
      ? { rows: lines.length }
      : undefined;
  },

  async execute(db, scope, { id, file }) {
    const { headers, lines } = await readSheet(file);
    const columns = await fieldsService.ensure(db, scope, {
      table: id,
      headers
    });
    const { items, failures } = service.create(db, scope, {
      id,
      rows: lines.map((line) =>
        Object.fromEntries(
          columns.flatMap((column, index) => {
            const value = clipboard.read(column, line[index] ?? '');
            return value === undefined ? [] : [[column.id, value]];
          })
        )
      )
    });

    return {
      count: items.length,
      columns: columns.map((column) => pick(column, 'id', 'name')),
      failures: failures.length
    };
  }
});

export default [exportRows, importRows];
