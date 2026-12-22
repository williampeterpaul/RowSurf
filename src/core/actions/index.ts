import { eq } from 'drizzle-orm';

import type { Database } from '@/core/database';
import { HttpError } from '@/core/request';
import { integration as table } from '@/shared/entities/integration';

import type { Outcome } from '@/core/fields/runners/types';

type Content = Record<string, unknown>;

export type Handler<S> = (
  db: Database,
  settings: S,
  content: Content
) => Promise<Outcome>;

// Failures that are the account's to fix, rather than the row's: its key, its plan, or its campaign.
const statuses = [401, 402, 403, 404];

/** The row's filled values as trimmed text, a list or object as its JSON. */
const values = (content: Content) =>
  Object.entries(content)
    .map(([key, value]): [string, string] => [
      key,
      value == null
        ? ''
        : typeof value === 'object'
        ? JSON.stringify(value)
        : String(value).trim()
    ])
    .filter(([, value]) => value);

/** Rethrows a failed call, first keeping it on the integration when the account is at fault. */
const rethrow =
  (db: Database, id: string) =>
  (error: unknown): never => {
    if (error instanceof HttpError && statuses.includes(error.statusCode))
      db.update(table)
        .set({ errorMessage: error.message.slice(0, 255) })
        .where(eq(table.id, id))
        .run();

    throw error;
  };

export const actions = { values, rethrow };
