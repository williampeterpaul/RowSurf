import { TRPCError } from '@trpc/server';
import { z } from 'zod';

import { selection } from '@/shared/selection';
import { BadRequest } from '@/core/errors';
import { ref } from '@/shared/schema';
import service from '@/core/services/cells';
import { defineTool } from './types';

const update = defineTool({
  name: 'cell_update',
  title: 'Fill in cells',
  description: `Type values into Manual, Classify, Research, Generate, Formula and property columns: up to 10 columns and ${selection.max} cells per call. Each value must suit its column: text, a number, true or false, or one of a select column's options; null clears the cell. Object and json columns can't be typed into, but their property columns can; a typed property cell keeps its value until the column it shows returns a different value. Rows not in the table, and values a column can't hold, come back as failures, and the rest are still written; a failing column does not stop the others. Columns that read these cells go stale, for column_run to redo. Typed cells of columns that run count as done, so column_run keeps them unless forced. Other columns that run are filled by column_run only.`,
  capability: 'write',

  input: z.object({
    table: service.schemas.update.shape.table,
    columns: z
      .array(
        z.object({
          id: ref.column.describe(
            'The Manual, Classify, Research, Generate, Formula or property column, by its ID from column_list'
          ),
          cells: service.schemas.update.shape.cells
        })
      )
      .min(1)
      .max(10)
      .describe('The columns to write, each with its cells')
  }),

  async execute(db, scope, { table, columns }) {
    if (
      columns.reduce((total, { cells }) => total + cells.length, 0) >
      selection.max
    )
      throw new BadRequest(`Up to ${selection.max} cells at a time`);

    const results = [];

    for (const { id, cells } of columns) {
      try {
        const { failures } = service.update(db, scope, {
          id,
          table,
          cells
        });

        results.push({ id, written: cells.length - failures.length, failures });
      } catch (error) {
        results.push({
          id,
          error:
            error instanceof TRPCError
              ? error.message
              : 'Unable to process request'
        });
      }
    }

    return { results };
  }
});

export default [update];
