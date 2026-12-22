import { eq } from 'drizzle-orm';

import type { Database } from '@/core/database';
import { publish } from '@/core/realtime';
import { cells } from '@/core/records/cells';
import { fields as fieldRecords } from '@/core/records/fields';
import { jobs } from '@/core/records/jobs';
import type { Scope } from '@/core/scope';
import type Field from '@/shared/entities/field';
import type Item from '@/shared/entities/item';
import type Job from '@/shared/entities/job';
import {
  table as tableEntity,
  type default as Table
} from '@/shared/entities/table';
import { upstream } from '@/shared/fields/definition';
import { group } from '@/shared/jobs';

export type Run = { job: Job; queued: number };

/** Queues the columns on `items`, and the runnable columns they need first on the rows they were queued on. */
const fields = (
  db: Database,
  scope: Scope,
  table: Pick<Table, 'id' | 'name'>,
  ids: Field['id'][],
  { items, force }: { items?: Item['id'][]; force?: boolean } = {}
): Run => {
  const columns = fieldRecords.columns(db, table.id);
  const dependencies = upstream
    .run(columns, { fields: ids, context: [] })
    .filter((entry) => !ids.includes(entry));

  // Queue the requested columns, re-running finished cells too when forced.
  const entries = cells.queue(db, table.id, ids, { items, force });
  // Queue upstream columns they read on the same rows, only where values are missing or stale.
  const entriesUpstream = cells.queue(db, table.id, dependencies, {
    items: entries.map(({ item }) => item)
  });

  publish(scope.workspace, 'cell', {
    cells: [...entries, ...entriesUpstream]
  });

  const { job, created } = jobs.ensure(db, scope, {
    name: `Running columns on ${table.name}`,
    type: 'fields',
    group: group.fields(table.id)
  });

  if (created) publish(scope.workspace, 'job');

  return { job, queued: entries.length };
};

/** Queues the table's auto columns on `items` when it has any; whether it did. */
const auto = (
  db: Database,
  scope: Scope,
  table: Table['id'],
  items: Item['id'][]
): boolean => {
  const entity = db
    .select()
    .from(tableEntity)
    .where(eq(tableEntity.id, table))
    .get();

  if (!entity) return false;

  const columns = fieldRecords
    .columns(db, table)
    .filter(({ id, runnable }) => runnable && entity.auto.includes(id));

  if (!columns.length) return false;

  fields(
    db,
    scope,
    entity,
    columns.map(({ id }) => id),
    { items }
  );

  return true;
};

export const queue = { fields, auto };
