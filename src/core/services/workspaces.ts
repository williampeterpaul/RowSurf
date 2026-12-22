import { asc, eq, sql } from 'drizzle-orm';
import { v7 } from 'uuid';
import { z } from 'zod';

import type { Database } from '@/core/database';
import { context } from '@/shared/entities/context';
import { table } from '@/shared/entities/table';
import {
  workspace,
  type default as Workspace
} from '@/shared/entities/workspace';
import { BadRequest, NotFound } from '@/core/errors';
import { rows } from '@/core/records/rows';
import { ref } from '@/shared/schema';

type Create = Pick<Workspace, 'name'>;
type Update = Pick<Workspace, 'id'> & Partial<Pick<Workspace, 'name'>>;

const list = (db: Database): Workspace[] =>
  db
    .select()
    .from(workspace)
    .orderBy(asc(workspace.createdAt), asc(workspace.id))
    .all();

const create = (db: Database, { name }: Create): Workspace =>
  db.transaction((tx) => {
    const entity = tx
      .insert(workspace)
      .values({ id: v7(), name })
      .returning()
      .get();

    tx.insert(context).values({ metadata: {}, workspaceId: entity.id }).run();

    return entity;
  });

const update = (db: Database, { id, name }: Update): Workspace => {
  const entity = db
    .update(workspace)
    .set({ name })
    .where(eq(workspace.id, id))
    .returning()
    .get();

  if (!entity) throw new NotFound('Workspace', id);

  return entity;
};

const remove = (db: Database, id: Workspace['id']): void => {
  const entity = db.select().from(workspace).where(eq(workspace.id, id)).get();

  if (!entity) throw new NotFound('Workspace', id);

  const total = db
    .select({ count: sql<number>`COUNT(*)` })
    .from(workspace)
    .get()!;

  if (total.count < 2) throw new BadRequest('Cannot delete the only workspace');

  db.transaction((tx) => {
    for (const entry of tx
      .select({ id: table.id })
      .from(table)
      .where(eq(table.workspaceId, entity.id))
      .all())
      rows.drop(tx, entry.id);

    tx.delete(workspace).where(eq(workspace.id, entity.id)).run();
  });
};

const name = z.string().min(1).max(128).describe('What to call it');

const schemas = {
  create: z.object({ name }),
  update: z.object({ id: ref.workspace, name: name.optional() })
};

const service = {
  schemas,
  list,
  create,
  update,
  remove
};

export default service;
