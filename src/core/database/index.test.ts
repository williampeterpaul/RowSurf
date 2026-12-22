import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { table } from '@/shared/entities/table';
import { workspace } from '@/shared/entities/workspace';
import { applyMigrations, open } from '.';

/** drizzle-kit's migration for a default on the workspace's name, which rebuilds the table. */
const migration = `PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE \`__new_workspace\` (
	\`id\` text PRIMARY KEY NOT NULL,
	\`name\` text DEFAULT 'Workspace' NOT NULL,
	\`avatar\` text,
	\`createdAt\` datetime DEFAULT (datetime('now')) NOT NULL,
	\`updatedAt\` datetime DEFAULT (datetime('now')) NOT NULL
);
--> statement-breakpoint
INSERT INTO \`__new_workspace\`("id", "name", "avatar", "createdAt", "updatedAt") SELECT "id", "name", "avatar", "createdAt", "updatedAt" FROM \`workspace\`;--> statement-breakpoint
DROP TABLE \`workspace\`;--> statement-breakpoint
ALTER TABLE \`__new_workspace\` RENAME TO \`workspace\`;--> statement-breakpoint
PRAGMA foreign_keys=ON;`;

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(path.join(os.tmpdir(), 'rowsurf-'));
});

afterEach(() => rmSync(dir, { recursive: true }));

describe('applyMigrations', () => {
  it('keeps the rows that refer to a table it rebuilds, and backs up the database first', () => {
    const file = path.join(dir, 'rowsurf.sqlite');
    const migrations = path.join(dir, 'migrations');
    const journal = path.join(migrations, 'meta', '_journal.json');
    const db = open(file);

    db.insert(workspace).values({ id: 'w1', name: 'Sales' }).run();
    db.insert(table).values({ workspaceId: 'w1', name: 'Leads' }).run();

    cpSync(path.join(__dirname, 'migrations'), migrations, { recursive: true });
    writeFileSync(path.join(migrations, 'default.sql'), migration);

    const { entries } = JSON.parse(readFileSync(journal, 'utf8'));

    entries.push({ tag: 'default', when: entries.at(-1).when + 1 });
    writeFileSync(journal, JSON.stringify({ entries }));

    applyMigrations(db, migrations);

    const backup = open(`${file}.backup`);

    expect(db.select().from(table).all()).toMatchObject([{ name: 'Leads' }]);
    expect(backup.select().from(table).all()).toMatchObject([
      { name: 'Leads' }
    ]);
    expect(db.$client.pragma('foreign_keys', { simple: true })).toBe(1);

    db.$client.close();
    backup.$client.close();
  });
});
