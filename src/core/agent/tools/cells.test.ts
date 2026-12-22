import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Database } from '@/core/database';

const update = vi.fn();

vi.mock('@/core/services/cells', async (original) => ({
  default: {
    ...(await original<typeof import('@/core/services/cells')>()).default,
    update: (...a: any[]) => update(...a)
  }
}));

import { selection } from '@/shared/selection';
import { BadRequest, NotFound } from '@/core/errors';
import { id } from '@/shared/testing/id';

import tools from './cells';

const db = {} as Database;
const ctx = { workspace: 'w1' };

const many = tools.find((t) => t.name === 'cell_update')!;

const [notes, stage, ai] = [id(1), id(2), id(3)];

const cells = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ item: id(100 + i), value: 'x' }));

describe('cell_update', () => {
  beforeEach(() => {
    update.mockReset();
    update.mockReturnValue({ failures: [] });
  });

  it('writes each column and says how each went', async () => {
    update.mockImplementation((_db, _scope, { id: field }) => ({
      failures:
        field === stage
          ? [{ item: id(101), error: 'Not a value for select column' }]
          : []
    }));

    const result = await many.execute(db, ctx, {
      columns: [
        { id: notes, cells: [{ item: id(100), value: 'Warm' }] },
        {
          id: stage,
          cells: [
            { item: id(100), value: 'Won' },
            { item: id(101), value: 'Lost' }
          ]
        }
      ]
    });

    expect(result).toEqual({
      results: [
        { id: notes, written: 1, failures: [] },
        {
          id: stage,
          written: 1,
          failures: [{ item: id(101), error: 'Not a value for select column' }]
        }
      ]
    });
  });

  it('carries on past a column it cannot write', async () => {
    const missing = id(4);

    update.mockImplementation((_db, _scope, { id: field }) => {
      if (field === ai)
        throw new BadRequest('Email is filled in by running it');
      if (field === missing) throw new NotFound('Column', field);
      return { failures: [] };
    });

    const result = await many.execute(db, ctx, {
      columns: [
        { id: ai, cells: cells(1) },
        { id: missing, cells: cells(1) },
        { id: notes, cells: cells(2) }
      ]
    });

    expect(result).toEqual({
      results: [
        { id: ai, error: 'Email is filled in by running it' },
        { id: missing, error: expect.any(String) },
        { id: notes, written: 2, failures: [] }
      ]
    });
  });

  it(`refuses more than ${selection.max} cells across its columns`, async () => {
    await expect(
      many.execute(db, ctx, {
        columns: [
          { id: notes, cells: cells(selection.max) },
          { id: stage, cells: cells(1) }
        ]
      })
    ).rejects.toThrow(`Up to ${selection.max} cells at a time`);
    expect(update).not.toHaveBeenCalled();
  });
});
