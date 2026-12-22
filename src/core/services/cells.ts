import { z } from 'zod';

import type { Database } from '@/core/database';
import { engine } from '@/core/engine';
import { values } from '@/core/fields/propagate';
import { publish, type CellPatch } from '@/core/realtime';
import { cells } from '@/core/records/cells';
import { fields } from '@/core/records/fields';
import { rows } from '@/core/records/rows';
import { routes } from '@/core/routes';
import type { Scope } from '@/core/scope';
import type { Value } from '@/shared/entities/cell';
import type Item from '@/shared/entities/item';
import { BadRequest, NotFound } from '@/core/errors';
import { types } from '@/shared/fields/types';
import { ref } from '@/shared/schema';
import { selection } from '@/shared/selection';

import tablesService from './tables';

type Update = z.output<typeof schemas.update>;
type Failure = { item: Item['id']; error: string };

/** Sets values typed into a field on a table's rows; for those that changed, the fields that read them go stale and the table's routes run once their cells settle. */
const update = (
  db: Database,
  scope: Scope,
  { id, table, cells: entries }: Update
): { failures: Failure[] } => {
  const target = tablesService.get(db, table, scope);
  const columns = fields.columns(db, target.id);
  const entity = columns.find((column) => column.id === id);

  if (!entity) throw new NotFound('Column', id);

  if (!types[entity.type].editable)
    throw new BadRequest(`${entity.name} is filled in by running it`);

  const members = new Set(
    rows
      .read(
        db,
        target.id,
        [],
        entries.map(({ item }) => item)
      )
      .map(({ item }) => item)
  );
  const failures: Failure[] = [];
  const lookup = new Map<Item['id'], Value>();

  for (const { item, value } of entries) {
    if (!members.has(item)) {
      failures.push({ item, error: 'Not in the table' });
      continue;
    }

    const result = values.parse(entity, value);

    if (result === undefined) {
      failures.push({
        item,
        error: `Not a value for ${entity.control} column`
      });
      continue;
    }

    lookup.set(item, result);
  }

  const items = cells.write(
    db,
    entity,
    [...lookup].map(([item, value]) => ({ item, value }))
  );

  if (!items.length) return { failures };

  const changes = items.map((item) => ({
    item,
    value: lookup.get(item) ?? null
  }));
  const patches: CellPatch[] = [
    ...changes.map(({ item, value }) => ({
      item,
      field: entity.id,
      state: 'done' as const,
      value,
      error: null
    })),
    ...values.propagate(db, columns, entity.id, changes)
  ];

  publish(scope.workspace, 'cell', { cells: patches });

  const tables = routes.settle(db, target.id, items);
  if (tables.length) engine.schedule(db, tables);

  return { failures };
};

const schemas = {
  update: z.object({
    id: ref.column,
    table: ref.table.describe(
      'The table the rows are in, by its ID from table_list'
    ),
    cells: z
      .array(
        z.object({
          item: ref.row,
          value: z
            .union([z.string(), z.number(), z.boolean()])
            .nullable()
            .describe('What to put in its cell, or null to clear it')
        })
      )
      .min(1)
      .max(selection.max)
      .describe('Each row and what to put in its cell')
  })
};

const service = {
  schemas,
  update
};

export default service;
