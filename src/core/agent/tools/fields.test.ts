import { describe, it, expect, vi } from 'vitest';
import type { Database } from '@/core/database';

const list = vi.fn();
const counts = vi.fn();

vi.mock('@/core/services/fields', async (original) => {
  const actual = await original<typeof import('@/core/services/fields')>();

  return {
    ...actual,
    default: {
      ...actual.default,
      list: (...a: unknown[]) => list(...a),
      counts: (...a: unknown[]) => counts(...a)
    }
  };
});

vi.mock('@/core/query/rows', async (original) => {
  const mod = await original<typeof import('@/core/query/rows')>();
  return {
    ...mod,
    query: { ...mod.query, verify: vi.fn() }
  };
});

import { id } from '@/shared/testing/id';

import tools from './fields';

const db = {} as Database;
const ctx = { workspace: 'w1' };

const columnList = tools.find((t) => t.name === 'column_list')!;

describe('column_list', () => {
  it('says which column a property column reads and what it shows of it', async () => {
    counts.mockReturnValue(new Map());
    list.mockReturnValue([
      {
        id: id(1),
        name: 'Lookup',
        type: 'action_http',
        control: 'json',
        metadata: {},
        runnable: true,
        tableId: id(9)
      },
      {
        id: id(2),
        name: 'Company',
        type: 'property',
        control: 'text',
        metadata: { field: id(1), property: 'data.company' },
        runnable: false,
        tableId: id(9)
      }
    ]);

    const { columns } = (await columnList.execute(db, ctx, {
      table: id(9)
    })) as { columns: { field?: string }[] };

    expect(columns[1]).toMatchObject({
      id: id(2),
      field: id(1),
      property: 'data.company'
    });
    expect(columns[0].field).toBeUndefined();
  });
});

describe('column_run', () => {
  const columnRun = tools.find((t) => t.name === 'column_run')!;

  const column = (type: string) => ({
    id: id(1),
    name: 'Column',
    type,
    control: 'boolean',
    metadata: {},
    runnable: true,
    tableId: id(9)
  });

  it('says how many rows it would run before a large run', async () => {
    list.mockReturnValue([column('decision')]);
    counts.mockReturnValue(
      new Map([
        [
          id(1),
          { empty: 500, stale: 0, error: 0, done: 0, skipped: 0, queued: 0 }
        ]
      ])
    );

    expect(
      await columnRun.execute(db, ctx, { id: id(1), table: id(9) })
    ).toMatchObject({
      confirm: { required: true, rows: 500 }
    });
  });
});
