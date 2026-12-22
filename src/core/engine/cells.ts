import { createHash } from 'crypto';
import { TRPCError } from '@trpc/server';

import type { Database } from '@/core/database';
import type Cell from '@/shared/entities/cell';
import type Field from '@/shared/entities/field';
import type Item from '@/shared/entities/item';
import type Table from '@/shared/entities/table';
import { NotFound } from '@/core/errors';
import { controls } from '@/shared/fields/controls';
import { definition } from '@/shared/fields/definition';
import { execute, runners, type Outcome } from '@/core/fields/runners';
import type { Inputs } from '@/core/fields/runners/types';
import { references } from '@/shared/fields/types';
import { log } from '@/shared/log';
import { publish } from '@/core/realtime';
import {
  cells as cellRecords,
  type CacheEntry,
  type CellEntry,
  type Result
} from '@/core/records/cells';
import { fields } from '@/core/records/fields';
import { rows } from '@/core/records/rows';
import { values } from '@/core/fields/propagate';
import { context } from '@/core/records/context';

import { retryDelay } from './errors';

const messageFailure = 'Something went wrong';

export const attemptsMax = 10;

/** A request's worth of a column's cells, as a dispatch reserves them to be worked out together. */
export type Request = {
  field: Field['id'];
  table: Table['id'];
  cells: Array<{ id: Cell['id']; item: Item['id'] }>;
  /** The pool it waits in: its key's, or else its column's or its runner's. */
  pool: string;
  /** How many of its pool run at once, as its key allowed when it was dispatched. */
  concurrent: number;
  group: string;
  attempt: number;
};

const outcomeResult = (outcome: Outcome | CacheEntry, hash: string): Result =>
  'error' in outcome
    ? { state: 'error', error: outcome.error }
    : {
        state: 'done',
        value: outcome.value ?? null,
        metadata: outcome.metadata ?? null,
        hash
      };

/** A queued cell with the inputs it runs on, and their hash, which keys its response. */
type CellPayload = Pick<CellEntry, 'id'> & {
  item: Item['id'];
  payload: string;
  hash: string;
};

type Failure = Pick<CellPayload, 'id' | 'item'> & { error: string };

/** A reserved or running cell and how it ends. */
type Entry = Pick<CellPayload, 'id' | 'item'> & { result: Result };

/**
 * Ends cells of a field, each with its response, its error or as skipped, in one transaction however
 * many there are, as a condition can skip most of a table; passes the values that changed on to what
 * reads them, and tells the workspace in one message; the items whose cells it ended, which leaves out
 * a cell no longer reserved or running, as when it saved already or its job was cancelled.
 */
export const save = (
  db: Database,
  field: Pick<Field, 'id' | 'tableId' | 'workspaceId'>,
  entries: Entry[]
): Item['id'][] => {
  if (!entries.length) return [];

  const lookup = new Map(
    entries.map(({ item, result }) => [
      item,
      result.state === 'done' ? result.value : null
    ])
  );
  const { ids, patches } = db.transaction((tx) => {
    const { cells: ids, items } = cellRecords.end(tx, field, entries);

    return {
      ids,
      patches: values.propagate(
        tx,
        fields.columns(tx, field.tableId),
        field.id,
        items.map((item) => ({ item, value: lookup.get(item) ?? null }))
      )
    };
  });
  const list = entries.filter(({ id }) => ids.has(id));

  if (list.length)
    publish(field.workspaceId, 'cell', {
      cells: [
        ...list.map(({ item, result }) => ({
          item,
          field: field.id,
          ...(result.state === 'error'
            ? result
            : {
                state: result.state,
                value: result.state === 'done' ? result.value : null,
                metadata: result.state === 'done' ? result.metadata : null,
                error: null
              })
        })),
        ...patches
      ]
    });

  return list.map(({ item }) => item);
};

/** What each item gives a field to read: the columns to the field's left as they show. */
export const inputs = (
  db: Database,
  table: Table['id'],
  columns: Field[],
  items: Item['id'][],
  entries: Record<string, string>
): Map<Item['id'], Inputs> => {
  const lookup = new Map(
    rows.read(db, table, columns, items).map((row) => [row.item, row.values])
  );

  return new Map(
    items.map((item) => {
      const data = lookup.get(item) ?? {};

      return [
        item,
        {
          item,
          row: columns.map(({ id, name, control, metadata }) => ({
            key: `field:${id}`,
            label: name,
            value:
              data[id] == null
                ? undefined
                : controls[control].display(data[id], metadata)
          })),
          context: entries
        }
      ];
    })
  );
};

const render = (
  db: Database,
  table: Table['id'],
  field: Field,
  columns: Field[],
  list: CellEntry[],
  entries: Record<string, string>
): Array<CellPayload | Failure> => {
  const runner = runners[field.type]!;
  const lookup = inputs(
    db,
    table,
    columns,
    list.map(({ itemId }) => itemId),
    entries
  );
  const settings = definition.schema(field).safeParse(field.metadata);

  if (!settings.success)
    log.error('column settings invalid', settings.error, {
      field: field.id
    });

  return list.map(({ itemId, ...cell }) => {
    const target = { ...cell, item: itemId };

    if (!settings.success)
      return { ...target, error: settings.error.issues[0].message };

    try {
      const payload = runner.render(field, lookup.get(itemId)!);

      return {
        ...target,
        payload,
        hash: createHash('sha256')
          .update(
            JSON.stringify([field.type, field.control, settings.data, payload])
          )
          .digest('hex')
      };
    } catch (error) {
      if (error instanceof TRPCError)
        return { ...target, error: error.message };

      log.error('cell render failed', error, { cell: cell.id });

      return { ...target, error: messageFailure };
    }
  });
};

/**
 * Works out one request's worth of a column's cells, and saves them together. Running it again
 * runs only the cells still running, since a cell already saved stays saved. A failure worth
 * retrying is thrown while attempts remain; any other, or the last, is written to every cell.
 * Nothing is saved once `signal` aborts.
 */
export const runRequest = async (
  db: Database,
  request: Request,
  signal: AbortSignal
): Promise<void> => {
  const ids = request.cells.map(({ id }) => id);

  cellRecords.start(db, ids);

  const columns = fields.columns(db, request.table);
  const index = columns.findIndex(({ id }) => id === request.field);

  if (index < 0) throw new NotFound('Column', request.field);

  const entity = columns[index];
  const runner = runners[entity.type]!;

  try {
    const entriesContext = context.values(
      db,
      { workspace: entity.workspaceId },
      references.setting(entity).context
    );
    const items = render(
      db,
      request.table,
      entity,
      columns.slice(0, index),
      cellRecords.entries(db, ids),
      entriesContext
    );
    const errors = items.filter((cell): cell is Failure => 'error' in cell);
    const entries = items.filter(
      (cell): cell is CellPayload => !('error' in cell)
    );
    // Another table may have cached the same inputs while these cells waited.
    const cache = cellRecords.cache(
      db,
      entity.workspaceId,
      runner.cache === false ? [] : entries.map(({ hash }) => hash)
    );
    const batch = entries.filter(({ hash }) => !cache.has(hash));
    const cells: Entry[] = [
      ...errors.map(({ id, item, error }) => ({
        id,
        item,
        result: { state: 'error' as const, error }
      })),
      ...entries.flatMap(({ id, item, hash }) => {
        const entry = cache.get(hash);

        return entry ? [{ id, item, result: outcomeResult(entry, hash) }] : [];
      })
    ];

    if (batch.length) {
      publish(entity.workspaceId, 'cell', {
        cells: batch.map(({ item }) => ({
          item,
          field: entity.id,
          state: 'running'
        }))
      });

      const outcomes = await execute(
        entity,
        batch.map(({ payload }) => payload),
        db
      );

      if (signal.aborted) return;

      cells.push(
        ...batch.map(({ id, item, hash }, i) => ({
          id,
          item,
          result: outcomeResult(outcomes[i], hash)
        }))
      );
    }

    save(db, entity, cells);
  } catch (error) {
    if (signal.aborted) return;

    if (retryDelay(error) !== undefined && request.attempt < attemptsMax) {
      cellRecords.release(db, ids);
      throw error;
    }

    log.error('cells failed', error, { field: entity.id });

    save(
      db,
      entity,
      request.cells.map(({ id, item }) => ({
        id,
        item,
        result: { state: 'error', error: messageFailure }
      }))
    );
  }
};
