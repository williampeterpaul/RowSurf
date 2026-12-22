import { eq, sql } from 'drizzle-orm';
import { z } from 'zod';

import type { Database } from '@/core/database';
import { publish } from '@/core/realtime';
import { partition } from '@/shared/util';
import { folder, type default as Folder } from '@/shared/entities/folder';
import { table, type default as Table } from '@/shared/entities/table';
import { NotFound } from '@/core/errors';
import { ref, uuid } from '@/shared/schema';

import type { Scope } from '@/core/scope';

type Move = {
  folders: Pick<Folder, 'id' | 'name' | 'position'>[];
  tables: (Pick<Table, 'id' | 'position'> & { folder: Folder['id'] | null })[];
};

const clean = (db: Database, scope: Scope): void => {
  db.run(sql`
    DELETE FROM "folder"
    WHERE "workspaceId" = ${scope.workspace}
      AND NOT EXISTS (
        SELECT 1 FROM "table" t
        WHERE t."folderId" = "folder"."id"
      )`);
};

const move = (db: Database, scope: Scope, data: Move): void => {
  const folders = db
    .select({ id: folder.id })
    .from(folder)
    .where(eq(folder.workspaceId, scope.workspace))
    .all();
  const tables = db
    .select({ id: table.id })
    .from(table)
    .where(eq(table.workspaceId, scope.workspace))
    .all();

  for (const entry of data.tables) {
    if (!tables.some((item) => item.id === entry.id))
      throw new NotFound('Table', entry.id);
    if (entry.folder && !data.folders.some((item) => item.id === entry.folder))
      throw new NotFound('Folder', entry.folder);
  }

  const [updates, inserts] = partition(data.folders, ({ id }) =>
    folders.some((item) => item.id === id)
  );

  db.transaction((tx) => {
    if (inserts.length)
      tx.insert(folder)
        .values(
          inserts.map((entry) => ({ ...entry, workspaceId: scope.workspace }))
        )
        .run();

    for (const entry of updates)
      tx.update(folder)
        .set({ name: entry.name, position: entry.position })
        .where(eq(folder.id, entry.id))
        .run();

    for (const entry of data.tables)
      tx.update(table)
        .set({ position: entry.position, folderId: entry.folder })
        .where(eq(table.id, entry.id))
        .run();

    clean(tx, scope);
  });

  // Folders come with the tables they hold.
  publish(scope.workspace, 'table');
};

const position = z.number().int().min(0);

const schemas = {
  move: z.object({
    folders: z
      .array(
        z.object({
          id: uuid("A folder's ID"),
          name: z.string().min(1).max(200),
          position
        })
      )
      .max(100),
    tables: z
      .array(
        z.object({
          id: ref.table,
          position,
          folder: uuid("A folder's ID").nullable()
        })
      )
      .max(100)
  })
};

const service = {
  schemas,
  move,
  clean
};

export default service;
