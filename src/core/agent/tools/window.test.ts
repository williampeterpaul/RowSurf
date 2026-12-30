import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { Connection } from '@/core/database';
import tablesService from '@/core/services/tables';
import { addItems, openDb } from '@/core/testing/db';
import { window } from '@/core/window';

import tools from './window';

let db: Connection;

const [get] = tools;

const scope = { workspace: 'w1' };

beforeEach(() => {
  db = openDb();
});

afterEach(() => {
  db.$client.close();
});

describe('window_get', () => {
  it('gives no rows when none are selected', async () => {
    const table = tablesService.create(db, scope, { name: 'Leads' });

    addItems(db, table.id, 1);
    window.filters.set('w1', { table: table.id });

    expect(await get.execute(db, scope, {})).toMatchObject({
      selected: { count: 0, rows: [] }
    });
  });
});
