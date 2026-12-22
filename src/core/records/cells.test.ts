import { eq } from 'drizzle-orm';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';

import { type Connection } from '@/core/database';
import { openDb } from '@/core/testing/db';
import { cell as cellTable } from '@/shared/entities/cell';
import {
  field as fieldTable,
  type default as Field
} from '@/shared/entities/field';
import { item as itemTable } from '@/shared/entities/item';
import { table as tableEntity } from '@/shared/entities/table';

import { cells, type CellEntry, type Result } from './cells';
import { rows } from './rows';

/** Against a real driver, since queueing is a single statement the database runs. */
let db: Connection;

const table = (workspace = 'w1') => {
  const entity = db
    .insert(tableEntity)
    .values({ name: 'Leads', workspaceId: workspace })
    .returning()
    .get();

  rows.sync(db, entity.id);

  return entity;
};

const field = (tableId: string, data: Partial<Field> = {}) => {
  const { workspaceId } = db
    .select({ workspaceId: tableEntity.workspaceId })
    .from(tableEntity)
    .where(eq(tableEntity.id, tableId))
    .get()!;

  const entity = db
    .insert(fieldTable)
    .values({
      name: 'Fit',
      type: 'research',
      control: 'text',
      metadata: { prompt: 'Does it fit?' },
      position: 0,
      ...data,
      workspaceId,
      tableId
    })
    .returning()
    .get();

  rows.sync(db, tableId);

  return entity;
};

/** Rows in a table, by item id. */
const add = (tableId: string, names: string[], workspace = 'w1') => {
  const items = db
    .insert(itemTable)
    .values(names.map(() => ({ workspaceId: workspace })))
    .returning()
    .all();

  rows.add(
    db,
    workspace,
    tableId,
    items.map(({ id }) => id)
  );

  return items.map(({ id }) => id);
};

/** The field's value on an item, as its table keeps it. */
const value = (column: Field, item: string) =>
  rows.values(db, column, [item])[0]?.value ?? null;

/** Ends a cell as its run saves it: whether its value changed, or nothing when it was neither reserved nor running. */
const end = (entry: CellEntry, result: Result) => {
  const row = db
    .select({ field: fieldTable })
    .from(cellTable)
    .innerJoin(fieldTable, eq(cellTable.fieldId, fieldTable.id))
    .where(eq(cellTable.id, entry.id))
    .get()!;
  const { cells: ended, items: changed } = cells.end(db, row.field, [
    { id: entry.id, item: entry.itemId, result }
  ]);

  return ended.has(entry.id) ? changed.length > 0 : undefined;
};

/** Each of the field's cells' states, by item. */
const states = (fieldId: string) =>
  Object.fromEntries(
    db
      .select({ itemId: cellTable.itemId, state: cellTable.state })
      .from(cellTable)
      .where(eq(cellTable.fieldId, fieldId))
      .all()
      .map(({ itemId, state }) => [itemId, state])
  );

/** The field's first queued cells, reserved and started, as a run holds them while it works them out. */
const startCells = (tableId: string, fieldId: string, limit: number) => {
  const list = cells.batch(db, tableId, fieldId, limit);
  const ids = list.map(({ id }) => id);

  cells.reserve(db, ids);
  cells.start(db, ids);

  return list;
};

/** Starts a cell again, as a forced run would. */
const restart = (tableId: string, fieldId: string, entry: CellEntry) => {
  cells.queue(db, tableId, [fieldId], { items: [entry.itemId], force: true });
  cells.reserve(db, [entry.id]);
  cells.start(db, [entry.id]);
};

beforeEach(() => {
  db = openDb([
    { id: 'w1', name: 'RowSurf' },
    { id: 'w2', name: 'Other' }
  ]);
});

afterEach(() => {
  db.$client.close();
});

describe('queue', () => {
  it("queues every row of the field's table, and says which cells", () => {
    const leads = table();
    const fit = field(leads.id);
    const [ada, bob] = add(leads.id, ['ada', 'bob']);

    const queued = cells.queue(db, leads.id, [fit.id]);

    expect(queued).toHaveLength(2);
    expect(
      queued.every((cell) => cell.field === fit.id && cell.state === 'queued')
    ).toBe(true);
    expect(new Set(queued.map((cell) => cell.item)).size).toBe(2);
    expect(states(fit.id)).toEqual({ [ada]: 'queued', [bob]: 'queued' });
  });

  it('returns nothing already queued', () => {
    const leads = table();
    const fit = field(leads.id);
    add(leads.id, ['ada']);

    cells.queue(db, leads.id, [fit.id]);

    expect(cells.queue(db, leads.id, [fit.id])).toEqual([]);
  });

  it('narrows to the items given', () => {
    const leads = table();
    const fit = field(leads.id);
    const [ada] = add(leads.id, ['ada', 'bob']);

    expect(
      cells.queue(db, leads.id, [fit.id], { items: [ada] })
    ).toHaveLength(1);
    expect(states(fit.id)).toEqual({ [ada]: 'queued' });
    expect(cells.queue(db, leads.id, [fit.id], { items: [] })).toEqual(
      []
    );
  });

  it('skips done cells unless forced, and requeues the rest', () => {
    const leads = table();
    const fit = field(leads.id);
    const [ada, bob, cat] = add(leads.id, ['ada', 'bob', 'cat']);

    cells.queue(db, leads.id, [fit.id]);

    const [one, two, three] = startCells(leads.id, fit.id, 10);
    end(one, {
      state: 'done',
      value: 'Yes',
      metadata: { reasoning: 'r' },
      hash: 'a'
    });
    end(two, { state: 'error', error: 'Down' });
    end(three, {
      state: 'done',
      value: 'No',
      metadata: { reasoning: 'r' },
      hash: 'b'
    });
    cells.cascade(db, [fit.id], [three.itemId]);

    expect(cells.queue(db, leads.id, [fit.id])).toHaveLength(2);
    expect(states(fit.id)).toEqual({
      [ada]: 'done',
      [bob]: 'queued',
      [cat]: 'queued'
    });

    expect(
      cells.queue(db, leads.id, [fit.id], { force: true })
    ).toHaveLength(1);
    expect(states(fit.id)).toEqual({
      [ada]: 'queued',
      [bob]: 'queued',
      [cat]: 'queued'
    });
  });

  it('leaves running cells to their run, even forced', () => {
    const leads = table();
    const fit = field(leads.id);
    const [ada, bob] = add(leads.id, ['ada', 'bob']);

    cells.queue(db, leads.id, [fit.id], { items: [ada] });
    startCells(leads.id, fit.id, 1);

    expect(cells.queue(db, leads.id, [fit.id])).toHaveLength(1);
    expect(states(fit.id)).toEqual({ [ada]: 'running', [bob]: 'queued' });

    expect(cells.queue(db, leads.id, [fit.id], { force: true })).toEqual(
      []
    );
    expect(states(fit.id)).toEqual({ [ada]: 'running', [bob]: 'queued' });
  });
});

describe('reserve', () => {
  it('reserves only cells still queued, so a second reserve of the same cells gets none', () => {
    const leads = table();
    const fit = field(leads.id);
    const [ada, bob] = add(leads.id, ['ada', 'bob', 'cat']);

    cells.queue(db, leads.id, [fit.id], { items: [ada, bob] });
    const ids = (cells.batch(db, leads.id, fit.id, 10)).map(
      ({ id }) => id
    );

    expect((cells.reserve(db, ids)).sort()).toEqual([...ids].sort());
    expect(cells.reserve(db, ids)).toEqual([]);
    expect(cells.reserve(db, [])).toEqual([]);
    expect(states(fit.id)).toEqual({
      [ada]: 'reserved',
      [bob]: 'reserved'
    });
    expect(cells.batch(db, leads.id, fit.id, 10)).toEqual([]);
  });
});

describe('start', () => {
  it('starts only cells reserved, so a request delivered twice runs them once', () => {
    const leads = table();
    const fit = field(leads.id);
    const [ada, bob] = add(leads.id, ['ada', 'bob']);

    cells.queue(db, leads.id, [fit.id]);
    const ids = (cells.batch(db, leads.id, fit.id, 10)).map(
      ({ id }) => id
    );

    expect(cells.start(db, ids)).toEqual([]);

    cells.reserve(db, ids);

    expect((cells.start(db, ids)).sort()).toEqual([...ids].sort());
    expect(cells.start(db, ids)).toEqual([]);
    expect(states(fit.id)).toEqual({
      [ada]: 'running',
      [bob]: 'running'
    });
  });
});

describe('busy', () => {
  it('names the rows given with a cell still to settle, leaving out rows the table removed', () => {
    const leads = table();
    const title = field(leads.id);
    const fit = field(leads.id, { position: 1 });
    const [ada, bob, cat] = add(leads.id, ['ada', 'bob', 'cat']);

    cells.queue(db, leads.id, [title.id], { items: [ada] });
    cells.queue(db, leads.id, [fit.id], { items: [bob, cat] });
    const [cell] = startCells(leads.id, fit.id, 1);

    expect(cells.open(db, leads.id, [ada, bob, cat]).sort()).toEqual(
      [ada, bob, cat].sort()
    );
    expect(cells.open(db, leads.id, [])).toEqual([]);
    expect(cells.count(db, leads.id, fit.id)).toBe(1);

    end(cell, { state: 'error', error: 'Down' });
    rows.purge(db, 'w1', leads.id, [cat]);

    expect(cells.open(db, leads.id, [ada, bob, cat]).sort()).toEqual(
      [ada, bob, cat]
        .filter((item) => item !== cell.itemId && item !== cat)
        .sort()
    );
    expect(cells.count(db, leads.id, fit.id)).toBe(0);
  });
});

describe('next', () => {
  it("lists the field's queued cells oldest first, each with its row's item", () => {
    const leads = table();
    const fit = field(leads.id);
    const other = field(leads.id, { position: 1 });
    const [ada, bob] = add(leads.id, ['ada', 'bob']);

    cells.queue(db, leads.id, [fit.id, other.id]);

    const entities = cells.batch(db, leads.id, fit.id, 10);

    expect(entities.map(({ itemId }) => itemId)).toEqual([ada, bob]);
    expect(cells.batch(db, leads.id, fit.id, 1)).toHaveLength(1);
  });

  it('holds back a cell while its row has one of the fields it reads to run', () => {
    const leads = table();
    const title = field(leads.id);
    const fit = field(leads.id, { position: 1 });
    const [ada, bob] = add(leads.id, ['ada', 'bob']);

    cells.queue(db, leads.id, [title.id], { items: [ada] });
    cells.queue(db, leads.id, [fit.id]);

    const batch = cells.batch(db, leads.id, fit.id, 10, [title.id]);

    expect(batch.map(({ itemId }) => itemId)).toEqual([bob]);

    const [entry] = startCells(leads.id, title.id, 1);

    expect(
      cells.batch(db, leads.id, fit.id, 10, [title.id]).map(
        ({ itemId }) => itemId
      )
    ).toEqual([bob]);

    end(entry, {
      state: 'done',
      value: 'CTO',
      metadata: null,
      hash: 'h'
    });

    expect(
      (cells.batch(db, leads.id, fit.id, 10, [title.id])).map(
        ({ itemId }) => itemId
      )
    ).toEqual([ada, bob]);
    expect(cells.batch(db, leads.id, fit.id, 10)).toHaveLength(2);
  });
});

describe('response', () => {
  it("finds a cell by its hash, and nothing of another workspace's", () => {
    const leads = table();
    const theirs = table('w2');
    const fit = field(leads.id);
    const their = field(theirs.id);
    add(leads.id, ['ada']);
    add(theirs.id, ['bob'], 'w2');

    cells.queue(db, leads.id, [fit.id]);
    cells.queue(db, theirs.id, [their.id]);

    const [mine] = startCells(leads.id, fit.id, 1);
    const [other] = startCells(theirs.id, their.id, 1);

    end(mine, {
      state: 'done',
      value: 'Yes',
      metadata: { reasoning: 'Says so' },
      hash: 'same'
    });
    end(other, {
      state: 'done',
      value: 'No',
      metadata: { reasoning: 'Says not' },
      hash: 'theirs'
    });

    expect(
      (cells.cache(db, 'w1', ['same', 'theirs'])).get('same')
    ).toEqual({
      value: 'Yes',
      metadata: { reasoning: 'Says so' },
      hash: 'same'
    });
    expect(cells.cache(db, 'w1', ['theirs'])).toEqual(new Map());
  });

  it('finds a response in a cell gone stale, and none in one that failed', () => {
    const leads = table();
    const fit = field(leads.id);
    add(leads.id, ['ada', 'bob']);

    cells.queue(db, leads.id, [fit.id]);
    const [stale, failed] = startCells(leads.id, fit.id, 2);
    end(stale, {
      state: 'done',
      value: 'Yes',
      metadata: { reasoning: 'r' },
      hash: 'h'
    });
    end(failed, {
      state: 'done',
      value: 'No',
      metadata: { reasoning: 'r' },
      hash: 'f'
    });
    cells.cascade(db, [fit.id], [stale.itemId]);
    restart(leads.id, fit.id, failed);
    end(failed, { state: 'error', error: 'Down' });

    const found = cells.cache(db, 'w1', ['h', 'f']);

    expect(found.get('h')).toMatchObject({ value: 'Yes' });
    expect(found.has('f')).toBe(false);
  });
});

describe('complete', () => {
  it('writes a value, and says whether it changed', () => {
    const leads = table();
    const fit = field(leads.id);
    add(leads.id, ['ada']);

    cells.queue(db, leads.id, [fit.id]);
    const [cell] = startCells(leads.id, fit.id, 1);
    const result = {
      state: 'done' as const,
      value: 'Yes',
      metadata: { reasoning: 'r' },
      hash: 'h'
    };

    expect(end(cell, result)).toBe(true);

    restart(leads.id, fit.id, cell);

    expect(end(cell, result)).toBe(false);

    expect(
      db.select().from(cellTable).where(eq(cellTable.id, cell.id)).get()
    ).toMatchObject({ state: 'done', hash: 'h', error: null });
    expect(value(fit, cell.itemId)).toBe('Yes');
  });

  it('writes an error, keeping the value it had and forgetting its hash', () => {
    const leads = table();
    const fit = field(leads.id);
    add(leads.id, ['ada']);

    cells.queue(db, leads.id, [fit.id]);
    const [cell] = startCells(leads.id, fit.id, 1);

    end(cell, {
      state: 'done',
      value: 'Yes',
      metadata: { reasoning: 'r' },
      hash: 'h'
    });
    restart(leads.id, fit.id, cell);

    expect(end(cell, { state: 'error', error: 'Down' })).toBe(false);
    expect(
      db.select().from(cellTable).where(eq(cellTable.id, cell.id)).get()
    ).toMatchObject({ state: 'error', hash: null, error: 'Down' });
    expect(value(fit, cell.itemId)).toBe('Yes');
  });

  it('ends a cell reserved but not yet started with its error, and no value', () => {
    const leads = table();
    const fit = field(leads.id);
    const [ada] = add(leads.id, ['ada']);

    cells.queue(db, leads.id, [fit.id]);
    const [cell] = cells.batch(db, leads.id, fit.id, 1);
    cells.reserve(db, [cell.id]);

    expect(
      end(cell, {
        state: 'done',
        value: 'Yes',
        metadata: null,
        hash: 'h'
      })
    ).toBeUndefined();
    expect(end(cell, { state: 'error', error: 'Limited' })).toBe(false);
    expect(states(fit.id)).toEqual({ [ada]: 'error' });
  });

  it('writes nothing on a cell not running, as when it saved already or its job was cancelled', () => {
    const leads = table();
    const fit = field(leads.id);
    add(leads.id, ['ada', 'bob']);

    cells.queue(db, leads.id, [fit.id]);
    const [saved, queued] = cells.batch(db, leads.id, fit.id, 2);
    cells.reserve(db, [saved.id]);
    cells.start(db, [saved.id]);
    const result = {
      state: 'done' as const,
      value: 'Yes',
      metadata: { reasoning: 'r' },
      hash: 'h'
    };

    expect(end(saved, result)).toBe(true);
    expect(end(saved, { state: 'error', error: 'Late' })).toBeUndefined();
    expect(end(queued, result)).toBeUndefined();
    expect(
      end(queued, { state: 'error', error: 'Down' })
    ).toBeUndefined();

    const states = Object.fromEntries(
      cells
        .get(db, [fit.id], [saved.itemId, queued.itemId])
        .map(({ itemId, state, error }) => [itemId, { state, error }])
    );

    expect(states).toEqual({
      [saved.itemId]: { state: 'done', error: null },
      [queued.itemId]: { state: 'queued', error: null }
    });
  });
});

describe('cascade', () => {
  it("marks only the given fields' done cells stale, on the given rows or on every row", () => {
    const leads = table();
    const a = field(leads.id);
    const b = field(leads.id, { position: 1 });
    const c = field(leads.id, { position: 2 });
    const [ada, bob] = add(leads.id, ['ada', 'bob']);

    cells.queue(db, leads.id, [a.id, b.id, c.id]);

    for (const id of [a.id, b.id])
      for (const cell of startCells(leads.id, id, 10))
        end(cell, {
          state: 'done',
          value: 'Yes',
          metadata: { reasoning: 'r' },
          hash: `${id}`
        });

    const [cell] = cells.batch(db, leads.id, c.id, 1);

    expect(cells.cascade(db, [b.id, c.id], [cell.itemId])).toEqual([
      { item: cell.itemId, field: b.id, state: 'stale' }
    ]);

    expect(states(a.id)).toEqual({ [ada]: 'done', [bob]: 'done' });
    expect(states(b.id)).toEqual({ [ada]: 'stale', [bob]: 'done' });
    expect(states(c.id)).toEqual({ [ada]: 'queued', [bob]: 'queued' });

    cells.invalidate(db, [b.id]);
    expect(states(a.id)).toEqual({ [ada]: 'done', [bob]: 'done' });
    expect(states(b.id)).toEqual({ [ada]: 'stale', [bob]: 'stale' });
  });
});

describe('write', () => {
  it('sets each item its own value, past a page of them, saying which changed', () => {
    const leads = table();
    const notes = field(leads.id, { type: 'static' });
    const items = add(
      leads.id,
      Array.from({ length: 501 }, (_, i) => `row ${i}`)
    );

    expect(
      cells.write(
        db,
        notes,
        items.map((item, i) => ({ item, value: `Note ${i}` }))
      )
    ).toHaveLength(501);
    expect(
      cells.write(db, notes, [
        { item: items[0], value: 'Note 0' },
        { item: items[500], value: 'Called' }
      ])
    ).toEqual([items[500]]);

    expect(
      db.select().from(cellTable).where(eq(cellTable.fieldId, notes.id)).all()
    ).toHaveLength(501);
    expect(value(notes, items[499])).toBe('Note 499');
    expect(value(notes, items[500])).toBe('Called');
  });

  it("takes an item given twice at its last value, and leaves out another workspace's items", () => {
    const leads = table();
    const notes = field(leads.id, { type: 'static' });
    const [ada] = add(leads.id, ['ada']);
    const [eve] = add((table('w2')).id, ['eve'], 'w2');

    expect(
      cells.write(db, notes, [
        { item: ada, value: 'First' },
        { item: eve, value: 'Elsewhere' },
        { item: ada, value: 'Last' }
      ])
    ).toEqual([ada]);
    expect(states(notes.id)).toEqual({ [ada]: 'done' });
    expect(value(notes, ada)).toBe('Last');
  });
});

describe('read', () => {
  it("reads the given fields' cells of the given items, by item and field id", () => {
    const leads = table();
    const a = field(leads.id);
    const b = field(leads.id, { position: 1 });
    add(leads.id, ['ada', 'bob']);

    cells.queue(db, leads.id, [a.id, b.id]);
    const [cell] = cells.batch(db, leads.id, a.id, 1);

    const read = cells.get(db, [a.id, b.id], [cell.itemId]);

    expect(read.map(({ fieldId }) => fieldId).sort()).toEqual(
      [a.id, b.id].sort()
    );
    expect(read.every(({ itemId }) => itemId === cell.itemId)).toBe(true);
    expect(cells.get(db, [a.id], [cell.itemId])).toHaveLength(1);
    expect(cells.get(db, [], [cell.itemId])).toEqual([]);
  });
});

describe('counts', () => {
  it("tallies each field's rows by state, with no cell as empty", () => {
    const leads = table();
    const a = field(leads.id);
    const b = field(leads.id, { position: 1 });
    const [ada] = add(leads.id, ['ada', 'bob', 'cat']);

    cells.queue(db, leads.id, [a.id], { items: [ada] });
    const [cell] = startCells(leads.id, a.id, 1);
    end(cell, { state: 'error', error: 'Down' });

    const counts = cells.counts(db, leads.id, [a.id, b.id]);

    expect(counts.get(a.id)).toEqual({
      queued: 0,
      reserved: 0,
      running: 0,
      done: 0,
      skipped: 0,
      error: 1,
      stale: 0,
      empty: 2
    });
    expect(counts.get(b.id)).toMatchObject({ empty: 3 });
  });

  it('tallies only the rows of the items given', () => {
    const leads = table();
    const a = field(leads.id);
    const [ada, bob] = add(leads.id, ['ada', 'bob', 'cat']);

    cells.queue(db, leads.id, [a.id], { items: [ada] });

    expect(
      (cells.counts(db, leads.id, [a.id], [ada, bob])).get(a.id)
    ).toMatchObject({ queued: 1, empty: 1 });
    expect(
      (cells.counts(db, leads.id, [a.id], [])).get(a.id)
    ).toMatchObject({
      queued: 0,
      empty: 0
    });
  });
});

describe('unqueue', () => {
  it("takes the table's queued cells off the queue: gone without a value, stale with one", () => {
    const leads = table();
    const fit = field(leads.id);
    const done = field(leads.id, { position: 1 });
    const [ada, bob] = add(leads.id, ['ada', 'bob']);
    const theirs = table();
    const their = field(theirs.id);
    const [cat] = add(theirs.id, ['cat']);

    cells.queue(db, leads.id, [fit.id, done.id]);
    cells.queue(db, theirs.id, [their.id]);
    const [first] = startCells(leads.id, fit.id, 1);
    end(first, {
      state: 'done',
      value: 'Yes',
      metadata: null,
      hash: 'h'
    });
    for (const cell of startCells(leads.id, done.id, 10))
      end(cell, {
        state: 'done',
        value: 'No',
        metadata: null,
        hash: 'd'
      });
    cells.queue(db, leads.id, [fit.id], { force: true });

    expect(states(fit.id)).toEqual({ [ada]: 'queued', [bob]: 'queued' });

    cells.unqueue(db, leads.id);

    expect(states(fit.id)).toEqual({ [ada]: 'stale' });
    expect(states(done.id)).toEqual({ [ada]: 'done', [bob]: 'done' });
    expect(states(their.id)).toEqual({ [cat]: 'queued' });
  });

  it('takes cells reserved or running back too, as their run stops with the job', () => {
    const leads = table();
    const fit = field(leads.id);
    const [ada, bob] = add(leads.id, ['ada', 'bob']);

    cells.queue(db, leads.id, [fit.id]);
    const [first, second] = startCells(leads.id, fit.id, 2);
    end(first, {
      state: 'done',
      value: 'Yes',
      metadata: null,
      hash: 'h'
    });
    cells.queue(db, leads.id, [fit.id], { items: [ada], force: true });
    cells.reserve(db, [first.id]);

    expect(Object.values(states(fit.id)).sort()).toEqual([
      'reserved',
      'running'
    ]);

    cells.unqueue(db, leads.id);

    expect(states(fit.id)).toEqual({ [ada]: 'stale' });
  });
});
