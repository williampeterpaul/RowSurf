import { rmSync } from 'fs';
import path from 'path';
import BetterSqlite3, { type RunResult } from 'better-sqlite3';
import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { readMigrationFiles } from 'drizzle-orm/migrator';
import type { BaseSQLiteDatabase } from 'drizzle-orm/sqlite-core';
import { v7 } from 'uuid';

import { schema } from './schema';

export type Database = BaseSQLiteDatabase<'sync', RunResult, typeof schema>;

export type Connection = ReturnType<typeof open>;

export const sqlList = (values: readonly (string | number)[]) =>
  sql`SELECT value FROM json_each(${JSON.stringify(values)})`;

/** Applies the folder's new migrations, after copying a database that has data to `<file>.backup`. */
export const applyMigrations = (db: Connection, migrationsFolder: string) => {
  const client = db.$client;
  const files = readMigrationFiles({ migrationsFolder });
  const isEmpty = !client.prepare('SELECT 1 FROM sqlite_master').get();
  const isOutdated =
    !isEmpty &&
    client
      .prepare('SELECT count(*) < ? FROM __drizzle_migrations')
      .pluck()
      .get(files.length);

  if (isOutdated) {
    const backup = `${client.name}.backup`;

    rmSync(backup, { force: true });
    client.prepare('VACUUM INTO ?').run(backup);
  }

  // Changing a column can rebuild its table and drop the old one, which with foreign keys on deletes every row that refers to it. A migration can't turn them off itself, inside its transaction.
  client.pragma('foreign_keys = OFF');
  migrate(db, { migrationsFolder });
  client.pragma('foreign_keys = ON');
};

export const open = (file: string) => {
  const client = new BetterSqlite3(file);

  client.pragma('journal_mode = WAL');
  client.pragma('legacy_alter_table = ON');
  client.function('uuidv7', () => v7());

  const db = drizzle(client, { schema });

  applyMigrations(db, path.join(__dirname, 'migrations'));

  return db;
};
