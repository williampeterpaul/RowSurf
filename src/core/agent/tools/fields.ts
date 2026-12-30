import { z } from 'zod';

import { group } from '@/shared/jobs';
import { selection } from '@/shared/selection';
import type Field from '@/shared/entities/field';
import { NotFound } from '@/core/errors';
import { downstream } from '@/shared/fields/definition';
import { references } from '@/shared/fields/types';
import { query } from '@/core/query/rows';
import type { Counts } from '@/core/records/cells';
import { ref } from '@/shared/schema';
import service, { type Create, type FieldListed } from '@/core/services/fields';
import runs from '@/core/services/runs';
import { columns } from '@/shared/registries/filters/columns';
import { defineTool } from './types';

const summary = (
  field: Field & Partial<Pick<FieldListed, 'auto'>> & { counts?: Counts }
) => ({
  id: field.id,
  member: columns.isFilterable(field) ? columns.path(field.id) : undefined,
  name: field.name,
  type: field.type,
  control: field.control,
  prompt: field.metadata.prompt,
  model: field.metadata.model,
  script: field.metadata.script,
  options: field.metadata.options,
  properties: field.metadata.properties,
  field: field.metadata.field,
  property: field.metadata.property,
  steps: field.metadata.steps,
  condition: field.condition,
  auto: field.auto,
  runnable: field.runnable,
  counts: field.counts
});

const list = defineTool({
  name: 'column_list',
  title: 'List columns',
  description:
    "List a table's columns, left to right. Each comes with its ID, member (its name in row_list rules and sort; object and json columns have none, as they can't filter or sort), type, control, settings, auto (whether it runs on new rows) and cell counts by state. A Classify number holds an expected score from 0 to 100 over five levels: 0 clearly outside, 25 probably outside, 50 cannot tell, 75 probably fits and 100 clearly fits; scores often fall between them.",
  capability: 'read',

  input: service.schemas.list,

  async execute(db, scope, { table }) {
    const data = service.list(db, scope, { table });
    const counts = service.counts(db, scope, {
      table,
      fields: data.map(({ id }) => id)
    });

    return {
      count: data.length,
      columns: data.map((field) =>
        summary({ ...field, counts: counts.get(field.id) })
      )
    };
  }
});

const create = defineTool({
  name: 'column_create',
  title: 'Add a column',
  description:
    'Add a column at the right of a table. Its type is what fills it in, and its control is what it holds; each type takes its own settings as metadata. A new column runs on no row until column_run, and on new rows only once table_update adds it to auto.',
  capability: 'write',

  input: z.object({
    table: ref.table.describe(
      'The table to add it to, by its ID from table_list'
    ),
    column: service.schemas.column
  }),

  async execute(db, scope, { table, column }) {
    return summary(
      await service.create(db, scope, { table, ...column } as Create)
    );
  }
});

const update = defineTool({
  name: 'column_update',
  title: 'Change a column',
  description:
    "Rename a column, change what it holds or its settings, or move it among its table's columns. A column must stay right of the columns its prompt reads, and left of the columns that read it. Changing a column's prompt, model, script, control, options, properties or condition makes its done and skipped cells stale, for column_run to redo. A property column of an object column follows its property: it can only move, and the property can't be removed while a column reads it. A property column of a json column can be renamed, retyped or set to another key.",
  capability: 'write',

  input: service.schemas.update,

  async execute(db, scope, { id, move, ...changes }) {
    if (move !== undefined) {
      const entity = await service.update(db, scope, { id, move });

      if (!Object.keys(changes).length) return summary(entity);
    }

    return summary(
      await service.update(db, scope, {
        id,
        ...changes
      } as Parameters<typeof service.update>[2])
    );
  }
});

const remove = defineTool({
  name: 'column_delete',
  title: 'Delete a column',
  description:
    "Delete a column by its ID, with its values and the columns of its table whose settings read it. It refuses while another column's condition reads it.",
  capability: 'destructive',

  input: z.object({ id: ref.column }),

  async preview(db, scope, { id }) {
    const field = service.get(db, id, scope);
    const data = service.list(db, scope, { table: field.tableId });
    const ids = downstream.walk(data, id, references.setting);

    return {
      target: summary(field),
      alsoDeleted: data.filter((column) => ids.includes(column.id)).map(summary)
    };
  },

  async execute(db, scope, { id }) {
    service.remove(db, id, scope);

    return { id, deleted: true };
  }
});

const run = defineTool({
  name: 'column_run',
  title: 'Run a column',
  description: `Run a column on its table's rows whose cells are empty, stale or in error, or on every row with force; items or where narrow the rows. Columns it reads run first where needed, a condition's first; what its settings read then runs only on the rows the condition passes. It asks first above ${selection.confirm} rows. The run continues in the background: check it with job_list and the group it returns, and read the values with row_list.`,
  capability: 'write',

  input: runs.schemas.column.extend({
    items: runs.schemas.column.shape.items.transform((value) =>
      value?.length ? value : undefined
    )
  }),

  async preview(db, scope, { id, table, items, force, where }) {
    const data = service.list(db, scope, { table });
    const field = data.find((column) => column.id === id);

    if (!field) throw new NotFound('Column', id);

    query.verify(db, scope, where ?? {}, table);

    let rows = items?.length;

    if (rows === undefined) {
      const counts = service.counts(db, scope, {
        table,
        fields: [id],
        where
      });
      const { empty, stale, error, done, skipped, queued } = counts.get(id)!;
      const count = empty + stale + error;

      rows = force ? count + done + skipped + queued : count;
    }

    return rows > selection.confirm
      ? { target: summary(field), rows }
      : undefined;
  },

  async execute(db, scope, { id, table, items, force, where }) {
    query.verify(db, scope, where ?? {}, table);

    const result = runs.create(db, scope, {
      id: table,
      fields: [id],
      items,
      force,
      where
    });

    return {
      id,
      type: service.get(db, id, scope).type,
      queued: result.queued,
      group: group.fields(table)
    };
  }
});

export default [list, create, update, remove, run];
