import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/core/realtime', () => ({ publish: vi.fn() }));
vi.mock('@/core/records/cells', async (original) => {
  const mod = await original<typeof import('@/core/records/cells')>();
  return {
    ...mod,
    cells: { ...mod.cells, invalidate: vi.fn() }
  };
});

import type { Connection } from '@/core/database';
import { cells } from '@/core/records/cells';
import { openDb } from '@/core/testing/db';
import { context } from '@/shared/entities/context';
import { field } from '@/shared/entities/field';
import { table } from '@/shared/entities/table';

import service from './context';

let db: Connection;

const scope = { workspace: 'w1' };
const scopeOther = { workspace: 'w2' };

const definition =
  '# Audience\n\nAgencies of **10 to 100** people that run outbound.';
const logo = 'https://cdn.example/acme.png';

beforeEach(() => {
  db = openDb([
    { id: 'w1', name: 'RowSurf' },
    { id: 'w2', name: 'Other' }
  ]);
  db.insert(context)
    .values([
      { metadata: {}, workspaceId: 'w1' },
      { metadata: {}, workspaceId: 'w2' }
    ])
    .run();
});

afterEach(() => {
  db.$client.close();
});

describe('context', () => {
  it('is empty before anything is saved', () => {
    expect(service.get(db, scope)).toEqual({});
  });

  it('keeps one per workspace', () => {
    const first = service.update(db, scope, {
      key: 'audience',
      name: 'Audience',
      value: definition
    });
    const second = service.update(db, scope, {
      key: 'tone',
      name: 'Tone',
      value: 'Plain'
    });

    expect(second.id).toBe(first.id);
    expect(
      db.select().from(context).where(eq(context.workspaceId, 'w1')).all()
    ).toHaveLength(1);
    expect(service.get(db, scope)).toEqual({
      audience: { name: 'Audience', value: definition },
      tone: { name: 'Tone', value: 'Plain' }
    });
  });

  it('keeps a new entry under the key its name gives', () => {
    expect(
      service.create(db, scope, { name: ' Tone of voice ', value: 'Plain' })
    ).toEqual({ key: 'tone-of-voice', name: 'Tone of voice', value: 'Plain' });
    expect(Object.keys(service.get(db, scope))).toEqual(['tone-of-voice']);
  });

  it('gives a new entry a key of its own when its name gives one in use', () => {
    const create = () =>
      service.create(db, scope, { name: 'Tone', value: 'Plain' }).key;

    expect([create(), create(), create()]).toEqual([
      'tone',
      'tone-2',
      'tone-3'
    ]);
  });

  it('renames an entry, keeping its key and text', () => {
    service.create(db, scope, { name: 'Tone', value: 'Plain' });
    service.update(db, scope, { key: 'tone', name: 'Voice' });

    expect(service.get(db, scope)).toEqual({
      tone: { name: 'Voice', value: 'Plain' }
    });
  });

  it('asks a new entry for its name', () => {
    expect(() =>
      service.update(db, scope, { key: 'tone', value: 'Plain' })
    ).toThrow('Give a new entry a name');
  });

  it('replaces one entry by key, keeping its name and the rest', () => {
    service.update(db, scope, {
      key: 'audience',
      name: 'Audience',
      value: definition
    });
    service.update(db, scope, { key: 'tone', name: 'Tone', value: 'Plain' });

    const { metadata } = service.update(db, scope, {
      key: 'tone',
      value: 'Warm'
    });

    expect(metadata).toEqual({
      audience: { name: 'Audience', value: definition },
      tone: { name: 'Tone', value: 'Warm' }
    });
  });

  it('removes one entry by key, keeping the rest', () => {
    service.update(db, scope, {
      key: 'audience',
      name: 'Audience',
      value: definition
    });
    service.update(db, scope, { key: 'tone', name: 'Tone', value: 'Plain' });
    service.remove(db, 'tone', scope);

    expect(service.get(db, scope)).toEqual({
      audience: { name: 'Audience', value: definition }
    });
  });

  it("keeps an entry's avatar when only its text changes", () => {
    service.update(db, scope, {
      key: 'acme',
      name: 'Acme',
      value: 'Rival',
      avatar: logo
    });
    service.update(db, scope, { key: 'acme', value: 'Main rival' });

    expect(service.get(db, scope)).toEqual({
      acme: { name: 'Acme', value: 'Main rival', avatar: logo }
    });
  });

  it('cannot remove an entry it does not have', () => {
    service.update(db, scope, { key: 'tone', name: 'Tone', value: 'Plain' });

    expect(() => service.remove(db, 'constructor', scope)).toThrow('not found');
    expect(() => service.remove(db, 'tone', scopeOther)).toThrow('not found');
  });

  it("never shows another workspace's", () => {
    service.update(db, scope, {
      key: 'audience',
      name: 'Audience',
      value: definition
    });

    expect(service.get(db, scopeOther)).toEqual({});
  });
});

describe('columns reading an entry', () => {
  const column = (prompt: string) => {
    const entity = db
      .insert(table)
      .values({ name: 'Leads', workspaceId: 'w1' })
      .returning()
      .get();

    return db
      .insert(field)
      .values({
        name: 'Fit',
        type: 'decision',
        control: 'boolean',
        runnable: true,
        position: 0,
        metadata: { prompt },
        workspaceId: 'w1',
        tableId: entity.id
      })
      .returning()
      .get();
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('go stale when the entry they read changes or goes, and stay as they are when only its avatar changes', () => {
    const fit = column('Is it {{context:audience}}?');

    service.update(db, scope, {
      key: 'audience',
      name: 'Audience',
      value: definition
    });
    service.update(db, scope, {
      key: 'audience',
      value: definition,
      avatar: logo
    });
    service.remove(db, 'audience', scope);

    expect(cells.invalidate).toHaveBeenCalledTimes(2);
    expect(cells.invalidate).toHaveBeenNthCalledWith(1, db, [fit.id]);
    expect(cells.invalidate).toHaveBeenNthCalledWith(2, db, [fit.id]);
  });

  it('leave every column alone when an entry nothing reads changes', () => {
    column('Is it {{context:audience}}?');

    service.update(db, scope, { key: 'tone', name: 'Tone', value: 'Plain' });
    service.remove(db, 'tone', scope);

    expect(cells.invalidate).toHaveBeenCalledTimes(2);
    expect(cells.invalidate).toHaveBeenNthCalledWith(1, db, []);
    expect(cells.invalidate).toHaveBeenNthCalledWith(2, db, []);
  });
});
