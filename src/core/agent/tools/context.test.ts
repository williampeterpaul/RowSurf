import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { Connection } from '@/core/database';
import service from '@/core/services/context';
import { openDb } from '@/core/testing/db';
import { context } from '@/shared/entities/context';

import tools from './context';

let db: Connection;

const [list, , update, remove] = tools;

const scope = { workspace: 'w1' };
const logo = 'https://cdn.example/acme.png';

beforeEach(() => {
  db = openDb();
  db.insert(context).values({ metadata: {}, workspaceId: 'w1' }).run();
});

afterEach(() => {
  db.$client.close();
});

describe('context_list', () => {
  it('lists each entry by key, with its name, text and avatar', async () => {
    await update.execute(db, scope, {
      key: 'acme',
      name: 'Acme',
      value: 'Rival',
      avatar: logo
    });
    await update.execute(db, scope, {
      key: 'tone',
      name: 'Tone',
      value: 'Plain'
    });

    expect(await list.execute(db, scope, {})).toEqual({
      count: 2,
      entries: [
        { key: 'acme', name: 'Acme', value: 'Rival', avatar: logo },
        { key: 'tone', name: 'Tone', value: 'Plain' }
      ]
    });
  });
});

describe('context_delete', () => {
  beforeEach(async () => {
    await update.execute(db, scope, {
      key: 'tone',
      name: 'Tone',
      value: 'Plain'
    });
  });

  it('returns the entry for the user to confirm, keeping it', async () => {
    expect(await remove.execute(db, scope, { key: 'tone' })).toEqual({
      confirm: {
        required: true,
        target: { key: 'tone', name: 'Tone', value: 'Plain' }
      }
    });
    expect(service.get(db, scope)).toEqual({
      tone: { name: 'Tone', value: 'Plain' }
    });
  });

  it('cannot delete an entry the workspace does not have', async () => {
    await expect(
      remove.execute(db, scope, { key: 'constructor' })
    ).rejects.toThrow('not found');
  });
});
