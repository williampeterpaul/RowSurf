import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/core/records/jobs', async (original) => {
  const mod = await original<typeof import('@/core/records/jobs')>();
  return {
    ...mod,
    jobs: {
      ...mod.jobs,
      ensure: vi.fn(() => ({ job: { id: id(1) }, created: false }))
    }
  };
});

vi.mock('@/core/engine', () => ({ engine: { schedule: vi.fn() } }));

vi.mock('@/core/realtime', () => ({ publish: vi.fn() }));

import type { Connection } from '@/core/database';
import { engine } from '@/core/engine';
import { publish } from '@/core/realtime';
import { cells } from '@/core/records/cells';
import { jobs } from '@/core/records/jobs';
import { rows } from '@/core/records/rows';
import { routes } from '@/core/routes';
import { addItems, cellStates, openDb } from '@/core/testing/db';
import type Field from '@/shared/entities/field';
import { item as itemTable } from '@/shared/entities/item';
import { table as tableEntity } from '@/shared/entities/table';
import { id } from '@/shared/testing/id';

import fieldsService, { type Create } from './fields';
import runsService from './runs';
import tablesService from './tables';

let db: Connection;

const scope = { workspace: 'w1' };

const createTable = (workspace = 'w1') => {
  const entity = db
    .insert(tableEntity)
    .values({ name: 'Leads', workspaceId: workspace })
    .returning()
    .get();

  rows.sync(db, entity.id);

  return entity;
};

const ai = (table: string, prompt: string, name = 'Fit'): Create => ({
  table,
  name,
  type: 'research',
  control: 'text',
  metadata: { prompt }
});

const manual = (table: string, name = 'Notes'): Create => ({
  table,
  name,
  type: 'static',
  control: 'text'
});

const settle = (column: Field, result: string) => {
  const list = cells.batch(db, column.tableId, column.id, 100);
  const ids = list.map(({ id }) => id);

  cells.reserve(db, ids);
  cells.start(db, ids);
  cells.end(
    db,
    column,
    list.map(({ id, itemId }) => ({
      id,
      item: itemId,
      result: {
        state: 'done',
        value: result,
        metadata: { reasoning: 'r' },
        hash: result
      }
    }))
  );
};

beforeEach(() => {
  vi.clearAllMocks();
  db = openDb([
    { id: 'w1', name: 'RowSurf' },
    { id: 'w2', name: 'Other' }
  ]);
});

afterEach(() => {
  db.$client.close();
});

describe('runs', () => {
  it('runs a column and the AI columns it reads, then starts the table going', async () => {
    const leads = createTable();
    const [ada, bob] = addItems(db, leads.id, 2);
    const notes = await fieldsService.create(db, scope, manual(leads.id));
    const title = await fieldsService.create(
      db,
      scope,
      ai(leads.id, 'Their title', 'Title')
    );
    const fit = await fieldsService.create(
      db,
      scope,
      ai(leads.id, `{{field:${title.id}}} {{field:${notes.id}}}`)
    );

    cells.queue(db, leads.id, [title.id, fit.id], { items: [ada] });
    settle(title, 'CTO');
    settle(fit, 'Yes');

    expect(
      runsService.create(db, scope, { id: leads.id, fields: [fit.id] })
    ).toEqual({
      job: { id: id(1) },
      queued: 1
    });
    expect(publish).toHaveBeenCalledWith('w1', 'cell', {
      cells: [
        { item: expect.any(String), field: fit.id, state: 'queued' },
        { item: expect.any(String), field: title.id, state: 'queued' }
      ]
    });
    expect(
      runsService.create(db, scope, {
        id: leads.id,
        fields: [fit.id],
        force: true
      })
    ).toEqual({
      job: { id: id(1) },
      queued: 1
    });
    expect(cellStates(db, fit)).toEqual({ [ada]: 'queued', [bob]: 'queued' });
    expect(cellStates(db, title)).toEqual({ [ada]: 'done', [bob]: 'queued' });
    expect(cellStates(db, notes)).toEqual({});
    expect(jobs.ensure).toHaveBeenCalledWith(db, scope, {
      name: 'Running columns on Leads',
      type: 'fields',
      group: `fields-${leads.id}`
    });
    expect(engine.schedule).toHaveBeenCalledWith(db, [leads.id]);

    expect(() =>
      runsService.create(db, scope, { id: leads.id, fields: [notes.id] })
    ).toThrow('This column does not run');
  });

  it('runs what a column reads only on the rows it runs on', async () => {
    const leads = createTable();
    const [ada, bob] = addItems(db, leads.id, 2);
    const title = await fieldsService.create(
      db,
      scope,
      ai(leads.id, 'Their title', 'Title')
    );
    const fit = await fieldsService.create(
      db,
      scope,
      ai(leads.id, `{{field:${title.id}}}`)
    );

    cells.queue(db, leads.id, [fit.id], { items: [ada] });
    settle(fit, 'Yes');

    expect(
      runsService.create(db, scope, { id: leads.id, fields: [fit.id] })
    ).toMatchObject({ queued: 1 });
    expect(cellStates(db, fit)).toEqual({ [ada]: 'done', [bob]: 'queued' });
    expect(cellStates(db, title)).toEqual({ [bob]: 'queued' });
  });

  it('queues auto columns and what they read when new rows are added to a table', async () => {
    const leads = createTable();
    const [ada] = addItems(db, leads.id, 1);
    const { id: bob } = db
      .insert(itemTable)
      .values({ workspaceId: 'w1' })
      .returning()
      .get();

    const notes = await fieldsService.create(db, scope, manual(leads.id));
    const title = await fieldsService.create(
      db,
      scope,
      ai(leads.id, 'Their title', 'Title')
    );
    const fit = await fieldsService.create(
      db,
      scope,
      ai(leads.id, `{{field:${title.id}}}`, 'Fit')
    );
    const quiet = await fieldsService.create(
      db,
      scope,
      ai(leads.id, 'Does it fit?', 'Quiet')
    );

    tablesService.update(db, scope, { id: leads.id, auto: [fit.id] });
    routes.add(db, scope, leads.id, [ada, bob]);

    expect(cellStates(db, fit)).toEqual({ [bob]: 'queued' });
    expect(cellStates(db, title)).toEqual({ [bob]: 'queued' });
    expect(cellStates(db, quiet)).toEqual({});
    expect(cellStates(db, notes)).toEqual({});
    expect(jobs.ensure).toHaveBeenCalledTimes(1);

    // Re-adding rows already in the table queues nothing.
    vi.clearAllMocks();
    settle(fit, 'Yes');
    routes.add(db, scope, leads.id, [ada, bob]);

    expect(cellStates(db, fit)).toEqual({ [bob]: 'done' });
    expect(jobs.ensure).not.toHaveBeenCalled();
  });
});
