import type Field from '@/shared/entities/field';
import type Item from '@/shared/entities/item';
import type { Row } from '@/shared/entities/row';
import type { CellPatch } from '@/core/realtime';
import { client } from '@/renderer/trpc';
import { states } from '@/shared/cells';

/** The table and the toolbar's search, rules and sort the rows are read with. */
export type Filters = Record<string, string | undefined>;

/** What changed: the ids shown, or these rows' values. */
export type Change = { type: 'ids' } | { type: 'rows'; rows: Row[] };

/** The row ids shown, a query's as they arrive, the filters it ran with, and how many rows the latest whole set of them held. */
export type Result = {
  id: number;
  table: string;
  filters: Filters;
  ids: Int32Array;
  final: boolean;
  count?: number;
};

/** Rows of values held at most; the one read longest ago goes first. */
const capacity = 5000;

/** Rows read at a time, in blocks of the ids shown, so a scroll asks for more only as it reaches a new block. */
const block = 50;

const cache = new Map<number, Row>();
const index = new Map<Item['id'], number>();
const idsRead = new Set<number>();
const timestamps = new Map<string, number>();
const listeners = new Set<(change: Change) => void>();

let currentWorkspace = '';
let currentFilters: Filters = {};
let queryId = 0;
let result: Result = {
  id: 0,
  table: '',
  filters: {},
  ids: new Int32Array(0),
  final: false
};
let idsLoading = new Set<number>();
let view = { start: 0, end: 0 };
let subscription: { unsubscribe: () => void } | undefined;

const emit = (change: Change) =>
  listeners.forEach((listener) => listener(change));

const subscribe = (listener: (change: Change) => void) => {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
};

/** Tells the core to stop sending the cells of these rows' items, those the store doesn't hold. */
const drop = (rows: Row[]) => {
  const items = rows
    .filter((row) => !index.has(row.item.id))
    .map((row) => row.item.id);

  if (items.length) client.row.drop.mutate({ items }).catch(console.error);
};

const cacheRows = (rows: Row[]) => {
  const entries: Row[] = [];

  for (const row of rows) {
    cache.delete(row.id);
    cache.set(row.id, row);
    index.set(row.item.id, row.id);
    idsRead.add(row.id);
  }

  for (const [id, row] of cache) {
    if (cache.size <= capacity) break;

    cache.delete(id);
    index.delete(row.item.id);
    idsRead.delete(id);
    entries.push(row);
  }

  drop(entries);
  emit({ type: 'rows', rows });
};

/** Holds `rows` in place of every row held, as another table's must be: row ids are a table's own. */
const replaceRows = (rows: Row[]) => {
  const rowsBefore = [...cache.values()];

  cache.clear();
  index.clear();
  idsRead.clear();
  timestamps.clear();
  idsLoading = new Set();
  cacheRows(rows);
  drop(rowsBefore);
};

const read = (range: Int32Array) => {
  const { table } = result;
  const batch = idsLoading;
  const ids = Array.from(range).filter(
    (id) => !idsRead.has(id) && !batch.has(id)
  );

  if (!currentWorkspace || !table || !ids.length) return;

  ids.forEach((id) => batch.add(id));
  client.row.read
    .query({ workspace: currentWorkspace, table, ids })
    .then((rows) => (batch === idsLoading ? cacheRows(rows) : drop(rows)))
    .catch(console.error)
    .finally(() => ids.forEach((id) => batch.delete(id)));
};

const prefetch = () => {
  const { start, end } = view;
  const { ids } = result;

  for (const id of ids.subarray(start, end)) {
    const row = cache.get(id);

    if (!row) continue;

    cache.delete(id);
    cache.set(id, row);
  }

  read(ids.subarray(start, end));
  read(
    ids.subarray(
      Math.max(0, (Math.floor(start / block) - 1) * block),
      (Math.ceil(end / block) + 1) * block
    )
  );
};

const patch = (cells: CellPatch[]) => {
  const rows = new Map<Item['id'], Row>();
  const now = performance.now();

  for (const [key, time] of timestamps)
    if (now - time > 500) timestamps.delete(key);

  for (const { item, ...entry } of cells) {
    const id = index.get(item);
    const row =
      rows.get(item) ?? (id === undefined ? undefined : cache.get(id));

    if (!row) continue;

    const cell = row.cells.find(({ field }) => field === entry.field);

    if (entry.state === 'done' && cell && states.run.includes(cell.state))
      timestamps.set(`${item}:${entry.field}`, now);

    rows.set(item, {
      ...row,
      cells: [
        ...row.cells.filter(({ field }) => field !== entry.field),
        { value: null, error: null, ...cell, ...entry }
      ]
    });
  }

  rows.forEach((row) => cache.set(row.id, row));
  if (rows.size) emit({ type: 'rows', rows: [...rows.values()] });
};

const query = (early: boolean) => {
  const filters = currentFilters;
  const table = filters.table ?? '';

  subscription?.unsubscribe();
  subscription = undefined;

  if (!currentWorkspace || !table) return;

  const id = ++queryId;
  let promise = Promise.resolve();

  // Each batch's ids show once their rows in view are read, so the grid goes from one screen of rows to the next, and
  // shows a row added, with no loading rows between. A block of them is read, as the view of a table shorter than the
  // screen holds only its rows, but for those the table's read since its last refresh. Each batch follows the last.
  const setResult = ({ ids, final }: Pick<Result, 'ids' | 'final'>) => {
    promise = promise
      .then(() => {
        const range = Array.from(ids.subarray(view.start, view.start + block));
        const keys =
          table === result.table
            ? range.filter((key) => !idsRead.has(key))
            : range;

        return keys.length
          ? client.row.read.query({
              workspace: currentWorkspace,
              table,
              ids: keys
            })
          : [];
      })
      .catch((error) => {
        console.error(error);
        return [];
      })
      .then((rows) => {
        if (id !== queryId) return drop(rows);

        if (table === result.table) cacheRows(rows);
        else replaceRows(rows);
        result = {
          id,
          table,
          filters,
          ids,
          final,
          count: final ? ids.length : result.count
        };
        emit({ type: 'ids' });
        prefetch();
      });
  };

  subscription = client.row.ids.subscribe(
    { workspace: currentWorkspace, filters, early },
    {
      onData: setResult,
      onError: () => setResult({ ids: new Int32Array(0), final: true })
    }
  );
};

const reset = () => {
  subscription?.unsubscribe();
  subscription = undefined;
  currentFilters = {};
  queryId++;
  result = {
    id: queryId,
    table: '',
    filters: {},
    ids: new Int32Array(0),
    final: false
  };
  replaceRows([]);
  emit({ type: 'ids' });
};

const wait = (test: (result: Result) => boolean) =>
  new Promise<Result>((resolve) => {
    const check = () => {
      if (!test(result)) return;

      listeners.delete(check);
      resolve(result);
    };

    listeners.add(check);
    check();
  });

export const rowsStore = {
  snapshot: () => result,
  workspace: (value: string) => {
    currentWorkspace = value;
  },
  filters: (workspaceId: string, value: Filters) => {
    currentWorkspace = workspaceId;
    currentFilters = value;
    // New filters show from the top.
    view = { start: 0, end: view.end - view.start };
    query(true);
  },
  at: (position: number) => cache.get(result.ids[position]),
  load: (start: number, end: number) => {
    view = { start, end };
    prefetch();
  },
  updatedAt: (item: Item['id'], field: Field['id']) =>
    timestamps.get(`${item}:${field}`),
  list: () => [...cache.values()],
  patch,
  refresh: () => {
    idsRead.clear();
    idsLoading = new Set();
    query(false);
  },
  reset,
  subscribe,
  wait,
  slice: async (start: number, end: number) => {
    const range = Array.from(result.ids.subarray(start, end));
    const rows = range.map((id) => cache.get(id));
    const ids = range.filter((_, i) => !rows[i]);

    if (!ids.length) return rows;

    const entries = await client.row.read.query({
      workspace: currentWorkspace,
      table: result.table,
      ids
    });
    const lookup = new Map(entries.map((row) => [row.id, row]));

    cacheRows(entries);
    return rows.map((row, i) => row ?? lookup.get(range[i]));
  },
  items: async (take: number) => {
    const { table, ids } = await wait(
      (entry) => entry.id === queryId && entry.final
    );

    return client.row.items.query({
      workspace: currentWorkspace,
      table,
      ids: Array.from(ids.subarray(0, take))
    });
  },
  metadata: (item: Item['id'], field: Field['id']) =>
    client.cell.metadata.query({ workspace: currentWorkspace, item, field })
};
