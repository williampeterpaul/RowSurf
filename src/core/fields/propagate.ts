import { eq } from 'drizzle-orm';

import type { Database } from '@/core/database';
import type { CellPatch } from '@/core/realtime';
import { cells } from '@/core/records/cells';
import { rows } from '@/core/records/rows';
import { cell, type Value } from '@/shared/entities/cell';
import {
  field as fieldTable,
  type default as Field
} from '@/shared/entities/field';
import type Item from '@/shared/entities/item';
import { controls } from '@/shared/fields/controls';
import { downstream } from '@/shared/fields/definition';
import { references, types } from '@/shared/fields/types';

const invalidate = (db: Database, workspace: string, key: string): void =>
  cells.invalidate(
    db,
    db
      .select()
      .from(fieldTable)
      .where(eq(fieldTable.workspaceId, workspace))
      .all()
      .filter(
        (column) =>
          column.runnable && references.field(column).context.includes(key)
      )
      .map(({ id }) => id)
  );

/** What follows from the field's cells changing to these values: what reads them goes stale, and what is worked out from them is worked out again. */
const propagate = (
  db: Database,
  columns: Field[],
  field: Field['id'],
  entries: Array<{ item: Item['id']; value: Value }>
): CellPatch[] => {
  const ids = downstream.walk(columns, field, references.field);
  const dependents = columns.filter(({ id }) => ids.includes(id));
  const patches = cells.cascade(
    db,
    dependents.filter(({ runnable }) => runnable).map(({ id }) => id),
    entries.map(({ item }) => item)
  );
  const updates: CellPatch[] = [];

  for (const dependent of downstream.list(
    columns,
    [field],
    references.compute
  )) {
    const compute = types[dependent.type].compute!;
    const values = new Map(
      entries.map(({ item, value }) => [item, compute.cell(dependent, value)])
    );

    for (const item of cells.write(
      db,
      dependent,
      [...values].map(([item, value]) => ({ item, value }))
    ))
      updates.push({
        item,
        field: dependent.id,
        value: values.get(item) ?? null,
        state: 'done',
        error: null
      });
  }

  return [...patches, ...updates];
};

/** Works out the field's values from the column it reads, on every row or only `items`'. */
const fill = (db: Database, column: Field, items?: Item['id'][]): void => {
  const compute = types[column.type].compute!;
  const [id] = references.setting(column).fields;
  const source = db
    .select()
    .from(fieldTable)
    .where(eq(fieldTable.id, id))
    .get();

  if (!source) return;

  const entries = rows
    .values(db, source, items)
    .map(({ item, value }) => ({ item, value: compute.cell(column, value) }));

  if (!items) db.delete(cell).where(eq(cell.fieldId, column.id)).run();

  rows.write(db, column, entries);
};

/** What a value typed into the field holds, or undefined when it holds nothing its control takes. */
const parse = (column: Field, value: unknown): Value | undefined =>
  value == null || value === ''
    ? null
    : controls[column.control].parse(value, column.metadata);

export const values = { invalidate, propagate, fill, parse };
