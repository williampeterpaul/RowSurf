import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'fs/promises';
import os from 'os';
import path from 'path';
import type { Database } from '@/core/database';
import type { Scope } from '@/core/scope';

const list = vi.fn();
const create = vi.fn();
const columns = vi.fn();
const link = vi.fn();

vi.mock('@/core/services/rows', async (original) => ({
  default: {
    ...(await original<typeof import('@/core/services/rows')>()).default,
    list: (...a: unknown[]) => list(...a),
    create: (...a: unknown[]) => create(...a),
    link: (...a: unknown[]) => link(...a)
  }
}));

vi.mock('@/core/records/fields', async (original) => {
  const mod = await original<typeof import('@/core/records/fields')>();
  return {
    ...mod,
    fields: { ...mod.fields, columns: (...a: unknown[]) => columns(...a) }
  };
});

vi.mock('@/core/services/fields', async (original) => ({
  default: {
    ...(await original<typeof import('@/core/services/fields')>()).default,
    ensure: async (
      _db: Database,
      _scope: Scope,
      { headers }: { headers: string[] }
    ) =>
      headers.map((name) => ({ id: name, name, control: 'text', metadata: {} }))
  }
}));

vi.mock('@/core/services/tables', () => ({
  default: { get: () => ({ name: 'Leads/May' }) }
}));

import { selection } from '@/shared/selection';
import { NotFound } from '@/core/errors';
import { id } from '@/shared/testing/id';

import csvTools from './csv';
import rowTools from './rows';

const db = {} as Database;
const scope = { workspace: 'w1' };

const [save] = csvTools.filter((t) => t.name === 'row_export');
const [add] = rowTools.filter((t) => t.name === 'row_link');
const [load] = csvTools.filter((t) => t.name === 'row_import');

const [table, name] = [id(1), id(2)];
const at = new Date('2026-12-01T09:00:00Z');

const row = (n: number, value: string) => ({
  item: { id: id(n) },
  createdAt: at,
  updatedAt: at,
  cells: [{ field: name, value, updatedAt: at }]
});

const withTempHome = () => {
  let dir = '';

  beforeEach(async () => {
    dir = await mkdtemp(path.join(os.tmpdir(), 'home-'));
    await mkdir(path.join(dir, 'Downloads'));
    vi.stubEnv('HOME', dir);
    columns.mockReturnValue([
      { id: name, name: 'Name', type: 'static', control: 'text', metadata: {} }
    ]);
  });

  afterEach(async () => {
    vi.unstubAllEnvs();
    await rm(dir, { recursive: true });
  });

  return () => dir;
};

describe('row_export', () => {
  const home = withTempHome();

  beforeEach(() => {
    list.mockReturnValue({
      data: [row(101, 'Ada'), row(102, 'Grace')],
      count: 2
    });
  });

  it('saves the rows to a CSV in Downloads, named for the table', async () => {
    const file = path.join(home(), 'Downloads', 'Leads-May.csv');

    expect(await save.execute(db, scope, { table })).toEqual({
      file,
      count: 2
    });
    expect(await readFile(file, 'utf8')).toBe(
      [
        '\uFEFFName,Added,Updated,Row ID',
        `Ada,2026-12-01,2026-12-01,${id(101)}`,
        `Grace,2026-12-01,2026-12-01,${id(102)}`,
        ''
      ].join('\r\n')
    );
  });

  it('never replaces a file already there', async () => {
    const file = path.join(home(), 'Downloads', 'Leads-May.csv');

    await writeFile(file, 'mine');

    expect(await save.execute(db, scope, { table })).toEqual({
      file: path.join(home(), 'Downloads', 'Leads-May 2.csv'),
      count: 2
    });
    expect(await readFile(file, 'utf8')).toBe('mine');
  });
});

describe('row_link', () => {
  const [leads, won] = [id(11), id(12)];

  const items = (n: number) => Array.from({ length: n }, (_, i) => id(100 + i));

  beforeEach(() => {
    link.mockReset();
  });

  it('adds the rows to each table and says how each went', async () => {
    expect(
      await add.execute(db, scope, {
        tables: [
          { id: leads, items: items(2) },
          { id: won, items: items(1) }
        ]
      })
    ).toEqual({
      results: [
        { id: leads, count: 2 },
        { id: won, count: 1 }
      ]
    });
    expect(link.mock.calls).toEqual([
      [db, scope, { id: leads, items: items(2) }],
      [db, scope, { id: won, items: items(1) }]
    ]);
  });

  it('carries on past a table it cannot add to', async () => {
    const missing = id(13);

    link.mockImplementation((_db, _scope, { id: target }) => {
      if (target === missing) throw new NotFound('Table', target);
    });

    expect(
      await add.execute(db, scope, {
        tables: [
          { id: missing, items: items(1) },
          { id: leads, items: items(2) }
        ]
      })
    ).toEqual({
      results: [
        { id: missing, error: expect.any(String) },
        { id: leads, count: 2 }
      ]
    });
  });

  it('asks first above 100 rows across its tables', async () => {
    expect(
      await add.execute(db, scope, {
        tables: [
          { id: leads, items: items(60) },
          { id: won, items: items(41) }
        ]
      })
    ).toEqual({ confirm: { required: true, rows: 101 } });
    expect(link).not.toHaveBeenCalled();
  });

  it(`refuses more than ${selection.max} rows across its tables`, async () => {
    await expect(
      add.execute(db, scope, {
        confirm: true,
        tables: [
          { id: leads, items: items(selection.max) },
          { id: won, items: items(1) }
        ]
      })
    ).rejects.toThrow(`Up to ${selection.max} rows at a time`);
    expect(link).not.toHaveBeenCalled();
  });
});

describe('row_import', () => {
  const home = withTempHome();

  beforeEach(() => {
    create.mockReset();
    create.mockReturnValue({ items: [id(201), id(202)], failures: [] });
  });

  it('fills the columns its headers name', async () => {
    const file = path.join(home(), 'leads.csv');

    await writeFile(file, '\uFEFFname,City\r\nAda,London\r\n,\r\nGrace,\r\n');

    expect(await load.execute(db, scope, { id: table, file })).toEqual({
      count: 2,
      columns: [
        { id: 'name', name: 'name' },
        { id: 'City', name: 'City' }
      ],
      failures: 0
    });
    expect(create).toHaveBeenCalledWith(db, scope, {
      id: table,
      rows: [
        { name: 'Ada', City: 'London' },
        { name: 'Grace', City: null }
      ]
    });
  });

  it("reads a workbook's first sheet, its values as a CSV writes them", async () => {
    await load.execute(db, scope, {
      id: table,
      file: path.resolve('src/core/testing/leads.xlsx')
    });

    expect(create).toHaveBeenCalledWith(db, scope, {
      id: table,
      rows: [
        {
          Name: 'Ada',
          City: null,
          Met: '2026-12-22',
          Score: '1234.5',
          Customer: 'true',
          Call: '2026-12-22T09:30:00.000Z'
        }
      ]
    });
  });

  it('asks first above 100 rows', async () => {
    const file = path.join(home(), 'leads.csv');

    await writeFile(
      file,
      ['Name', ...Array.from({ length: 101 }, (_, n) => `Row ${n}`)].join('\n')
    );

    expect(await load.execute(db, scope, { id: table, file })).toEqual({
      confirm: { required: true, rows: 101 }
    });
    expect(create).not.toHaveBeenCalled();
  });
});
