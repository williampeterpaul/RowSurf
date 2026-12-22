import { eq } from 'drizzle-orm';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

const { publish } = vi.hoisted(() => ({ publish: vi.fn() }));

vi.mock('@/core/engine', () => ({ engine: { cancel: vi.fn() } }));

vi.mock('@/core/realtime', () => ({ publish }));

import { open, type Connection } from '@/core/database';
import { engine } from '@/core/engine';
import { cells } from '@/core/records/cells';
import { rows } from '@/core/records/rows';
import { cell } from '@/shared/entities/cell';
import { field } from '@/shared/entities/field';
import { item } from '@/shared/entities/item';
import { job } from '@/shared/entities/job';
import { table } from '@/shared/entities/table';
import { workspace } from '@/shared/entities/workspace';
import { admin } from '@/core/testing/mocks';
import { id } from '@/shared/testing/id';
import service from './jobs';

let db: Connection;

describe('jobs', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    db = open(':memory:');
    db.insert(workspace)
      .values([
        { id: 'ws1', name: 'One' },
        { id: 'ws2', name: 'Two' }
      ])
      .run();
  });

  afterEach(() => {
    db.$client.close();
  });

  describe('cancel', () => {
    it("tells each cancelled job's workspace, and stops each group's runs", async () => {
      db.insert(job)
        .values([
          {
            id: id(1),
            name: 'One',
            type: 'fields',
            group: `fields-${id(12)}`,
            status: 'processing',
            workspaceId: 'ws1'
          },
          {
            id: id(2),
            name: 'Two',
            type: 'fields',
            group: `fields-${id(13)}`,
            status: 'queued',
            workspaceId: 'ws2'
          }
        ])
        .run();

      await service.cancel(db, [`fields-${id(12)}`, `fields-${id(13)}`]);

      expect(publish).toHaveBeenCalledWith('ws1', 'job');
      expect(publish).toHaveBeenCalledWith('ws2', 'job');
      expect(engine.cancel).toHaveBeenCalledWith([
        `fields-${id(12)}`,
        `fields-${id(13)}`
      ]);
    });

    it("takes a column run's cells off the queue, even with no job left open", async () => {
      const entity = db
        .insert(table)
        .values({ id: id(12), name: 'Leads', workspaceId: 'ws1' })
        .returning()
        .get();
      const column = db
        .insert(field)
        .values({
          name: 'Fit',
          type: 'research',
          control: 'text',
          runnable: true,
          tableId: entity.id,
          workspaceId: 'ws1'
        })
        .returning()
        .get();
      const row = db
        .insert(item)
        .values({ workspaceId: 'ws1' })
        .returning()
        .get();

      rows.sync(db, entity.id);
      rows.add(db, 'ws1', entity.id, [row.id]);
      cells.queue(db, entity.id, [column.id]);

      await service.cancel(db, [`fields-${entity.id}`]);

      expect(db.select().from(cell).all()).toEqual([]);
    });
  });

  describe('remove', () => {
    it("cancels the job's whole group, not just the job", async () => {
      db.insert(job)
        .values([
          {
            id: id(3),
            name: 'One',
            type: 'fields',
            group: `fields-${id(12)}`,
            status: 'processing',
            workspaceId: 'ws1'
          },
          {
            id: id(4),
            name: 'Two',
            type: 'import',
            group: `fields-${id(12)}`,
            status: 'queued',
            workspaceId: 'ws1'
          }
        ])
        .run();

      await service.remove(db, id(3), admin);

      expect(
        db
          .select({ id: job.id, status: job.status })
          .from(job)
          .where(eq(job.group, `fields-${id(12)}`))
          .all()
      ).toEqual([
        { id: id(3), status: 'cancelled' },
        { id: id(4), status: 'cancelled' }
      ]);
      expect(engine.cancel).toHaveBeenCalledWith([`fields-${id(12)}`]);
    });

    it('cancels nothing for a job it cannot find', () => {
      expect(() => service.remove(db, id(3), admin)).toThrow();
      expect(engine.cancel).not.toHaveBeenCalled();
    });
  });
});
