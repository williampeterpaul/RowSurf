import { eq } from 'drizzle-orm';

import type { Database } from '@/core/database';
import type { Scope } from '@/core/scope';
import {
  context as contextTable,
  type default as Context
} from '@/shared/entities/context';

const find = (db: Database, scope: Scope): Context | undefined =>
  db
    .select()
    .from(contextTable)
    .where(eq(contextTable.workspaceId, scope.workspace))
    .get();

const get = (db: Database, scope: Scope): Context['metadata'] =>
  find(db, scope)?.metadata ?? {};

const values = (
  db: Database,
  scope: Scope,
  keys: string[]
): Record<string, string> => {
  const metadata = keys.length ? get(db, scope) : {};

  return Object.fromEntries(
    keys.flatMap((key) =>
      Object.hasOwn(metadata, key) ? [[key, metadata[key].value]] : []
    )
  );
};

export const context = { find, get, values };
