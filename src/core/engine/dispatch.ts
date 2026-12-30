import type { Database } from '@/core/database';
import { group } from '@/shared/jobs';
import type Field from '@/shared/entities/field';
import type Item from '@/shared/entities/item';
import type Table from '@/shared/entities/table';
import { upstream } from '@/shared/fields/definition';
import { models, type Model } from '@/shared/fields/models';
import { keys } from '@/core/keys';
import { runners } from '@/core/fields/runners';
import { tokens } from '@/core/fields/runners/shared';
import type { Inputs } from '@/core/fields/runners/types';
import { scripts } from '@/core/fields/script';
import { references } from '@/shared/fields/types';
import { publish } from '@/core/realtime';
import { cells, type CellEntry, type Result } from '@/core/records/cells';
import { fields } from '@/core/records/fields';
import { jobs } from '@/core/records/jobs';
import { context } from '@/core/records/context';

import { inputs, save, type Request } from './cells';

const backlog = 10;
const conditionTimeMax = 10_000;

/**
 * A field's queued cells, sorted before any is reserved: those that still miss a column its
 * condition reads get it queued, and the table run again for them; of the rest, those the condition
 * skips or fails on end here, free; those it passes that still miss a column the field's settings
 * need first get it queued, and the table run again for it; the rest can run now.
 */
const applyCondition = async (
  db: Database,
  table: Table['id'],
  field: Field,
  columns: Field[],
  entities: CellEntry[]
): Promise<{
  selection: CellEntry[];
  items: Item['id'][];
  rerun: boolean;
}> => {
  const lookup = field.condition
    ? inputs(
        db,
        table,
        columns,
        entities.map(({ itemId }) => itemId),
        context.values(
          db,
          { workspace: field.workspaceId },
          references.condition(field).context
        )
      )
    : new Map<Item['id'], Inputs>();
  const conditions = upstream.run(columns, references.condition(field));
  const dependencies = upstream.run(columns, references.setting(field));
  const lookupCells = new Map(
    cells
      .get(
        db,
        [...conditions, ...dependencies],
        entities.map(({ itemId }) => itemId)
      )
      .map((entry) => [`${entry.itemId}:${entry.fieldId}`, entry])
  );
  const isMissing = (cell: CellEntry, ids: string[]) =>
    ids.some((id) => {
      const match = lookupCells.get(`${cell.itemId}:${id}`);

      return (
        !match ||
        match.state === 'stale' ||
        (match.state === 'error' && match.updatedAt < cell.updatedAt)
      );
    });
  const deadline = Date.now() + conditionTimeMax;
  const selection: CellEntry[] = [];
  const results: Array<{
    cell: CellEntry;
    result: Exclude<Result, { state: 'done' }>;
  }> = [];
  const entriesCondition: CellEntry[] = [];
  const queue: CellEntry[] = [];

  for (const cell of entities) {
    if (isMissing(cell, conditions)) {
      entriesCondition.push(cell);
      continue;
    }

    const response = field.condition
      ? await scripts.condition(
          field.condition.code,
          tokens(lookup.get(cell.itemId)!)
        )
      : { value: true };

    if ('error' in response)
      results.push({
        cell,
        result: { state: 'error', error: `Condition failed: ${response.error}` }
      });
    else if (!response.value)
      results.push({ cell, result: { state: 'skipped' } });
    else if (isMissing(cell, dependencies)) queue.push(cell);
    else selection.push(cell);

    if (Date.now() > deadline) break;
  }

  const ids = new Set(
    cells.reserve(
      db,
      results.map(({ cell }) => cell.id)
    )
  );
  const items = save(
    db,
    field,
    results
      .filter(({ cell }) => ids.has(cell.id))
      .map(({ cell, result }) => ({ id: cell.id, item: cell.itemId, result }))
  );

  const patches = [
    ...cells.queue(db, table, conditions, {
      items: entriesCondition.map(({ itemId }) => itemId)
    }),
    ...cells.queue(db, table, dependencies, {
      items: queue.map(({ itemId }) => itemId)
    })
  ];
  const itemsPatched = new Set(patches.map(({ item }) => item));

  if (patches.length) publish(field.workspaceId, 'cell', { cells: patches });

  return {
    selection: [
      ...selection,
      ...queue.filter(({ itemId }) => !itemsPatched.has(itemId))
    ],
    items,
    rerun: patches.length > 0
  };
};

/**
 * Reserves what can run of the table's queued cells, column by column, as requests: the requests,
 * the names of the columns they run, the items whose cells ended without running, and whether the
 * table needs dispatching again for cells it queued.
 */
export const dispatch = async (db: Database, table: Table['id']) => {
  const columns = fields.columns(db, table);
  const requests: Request[] = [];
  const names: string[] = [];
  const items: Item['id'][] = [];
  let rerun = false;

  for (const [index, field] of columns.entries()) {
    const runner = runners[field.type];

    if (!field.runnable || !runner) continue;

    const sources = [
      ...upstream.walk(columns, references.field(field), references.field),
      ...(runner.row
        ? columns
            .slice(0, index)
            .filter(({ runnable }) => runnable)
            .map(({ id }) => id)
        : [])
    ];
    const size = runner.batch ?? 1;
    const provider =
      runner.provider ?? models[field.metadata.model as Model]?.provider;
    const key = provider
      ? keys.limits(
          db,
          provider,
          field.metadata.integration as string | undefined
        )
      : null;
    const concurrent = key?.limits.concurrent ?? runner.capacity.concurrent;
    const pool =
      key?.id ??
      (runner.capacity.scope
        ? `${runner.capacity.name}:${field.id}`
        : runner.capacity.name);
    const count = cells.count(db, table, field.id);
    const entities = cells.batch(
      db,
      table,
      field.id,
      Math.max(0, concurrent * backlog * size - count),
      sources
    );

    if (!entities.length) continue;

    const result = await applyCondition(
      db,
      table,
      field,
      columns.slice(0, index),
      entities
    );
    const { selection } = result;

    items.push(...result.items);
    rerun ||= result.rerun;

    if (!selection.length) continue;

    const remainder = count ? selection.length % size : 0;
    const batch = selection.slice(0, selection.length - remainder);
    const ids = new Set(
      cells.reserve(
        db,
        batch.map(({ id }) => id)
      )
    );
    const reservations = batch
      .filter(({ id }) => ids.has(id))
      .map(({ id, itemId }) => ({ id, item: itemId }));

    if (!reservations.length) continue;

    names.push(field.name);
    requests.push(
      ...Array.from(
        { length: Math.ceil(reservations.length / size) },
        (_, i): Request => ({
          field: field.id,
          table,
          cells: reservations.slice(i * size, (i + 1) * size),
          pool,
          concurrent,
          group: group.fields(table),
          attempt: 1
        })
      )
    );
  }

  return { requests, names, items, rerun };
};

/** Moves the table's job on: to processing with the columns now running, then closed once none of its cells is left to run. */
export const track = (
  db: Database,
  table: Table['id'],
  names: string[]
): void => {
  const job = jobs.open(db, group.fields(table));

  if (!job) return;

  const workspace = job.workspaceId;

  if (names.length) {
    if (jobs.start(db, job.id)) publish(workspace, 'job');

    const stage = `Running ${names.join(', ')}`;

    if (job.stage !== stage && jobs.stage(db, job.id, stage))
      publish(workspace, 'job');
  }

  if (jobs.settle(db, job.id, table)) publish(workspace, 'job');
};
