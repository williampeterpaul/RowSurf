import { eq } from 'drizzle-orm';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';

import { open, type Connection } from '@/core/database';
import { context } from '@/shared/entities/context';
import { table } from '@/shared/entities/table';
import type Workspace from '@/shared/entities/workspace';

import service from './workspaces';

let db: Connection;
let sales: Workspace;
let acme: Workspace;

beforeEach(() => {
  db = open(':memory:');

  sales = service.create(db, { name: 'Sales' });
  acme = service.create(db, { name: 'Acme' });
});

afterEach(() => {
  db.$client.close();
});

describe('workspaces', () => {
  it('makes a workspace with no tables and an empty context', () => {
    expect(
      db.select().from(table).where(eq(table.workspaceId, sales.id)).all()
    ).toEqual([]);
    expect(
      db.select().from(context).where(eq(context.workspaceId, sales.id)).get()
    ).toMatchObject({ metadata: {} });
  });

  it('gives workspaces of the same name their own IDs', () => {
    expect(service.create(db, { name: 'Acme' }).id).not.toBe(acme.id);
  });

  it('lists every workspace', () => {
    expect(service.list(db)).toEqual([sales, acme]);
  });

  it('renames a workspace', () => {
    expect(service.update(db, { id: sales.id, name: 'Brand' })).toMatchObject({
      id: sales.id,
      name: 'Brand'
    });
  });

  it('refuses to remove the only workspace', () => {
    service.remove(db, acme.id);

    expect(() => service.remove(db, sales.id)).toThrow('only workspace');
  });
});
