import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi
} from 'vitest';

import { once } from 'events';
import { mkdtemp, rm } from 'fs/promises';
import { createServer } from 'http';
import type { AddressInfo } from 'net';
import os from 'os';
import path from 'path';
import type {
  TRPCClientOutgoingMessage,
  TRPCResponseMessage
} from '@trpc/server/rpc';
import { parse, stringify } from 'devalue';
import { sql } from 'drizzle-orm';
import { WebSocket } from 'ws';

import { config } from '@/core/config';
import { open as openDb, type Connection } from '@/core/database';
import {
  field as fieldTable,
  type default as Field
} from '@/shared/entities/field';
import {
  item as itemTable,
  type default as Item
} from '@/shared/entities/item';
import {
  table as tableEntity,
  type default as Table
} from '@/shared/entities/table';
import { workspace } from '@/shared/entities/workspace';
import { events, publish, type CellPatch } from '@/core/realtime';
import { cells } from '@/core/records/cells';
import { rows } from '@/core/records/rows';
import tables from '@/core/services/tables';
import { columns } from '@/shared/registries/filters/columns';
import { listener } from '@/shared/listener';

import { port } from './port';

type Port = {
  received: TRPCResponseMessage[];
  send: (message: TRPCClientOutgoingMessage) => void;
  close: () => void;
};

type Batch = { ids: Int32Array; final: boolean };

const people = [
  ['ada', 3],
  ['bob', 1],
  ['eve', 4],
  ['max', 2]
] as const;

type Person = (typeof people)[number][0];

let db: Connection;
let table: Table;
let fields: Record<'name' | 'score', Field>;
const items = {} as Record<Person, Item['id']>;
let ids: Record<Person, number>;
let url: string;

const ports: Port[] = [];

/** Opens the socket from `origin` and sends `token` first, as the window's pages do. */
const open = async (
  origin = 'app://rowsurf',
  token = config.tokens.socket
): Promise<Port> => {
  const socket = new WebSocket(url, { origin });
  const received: TRPCResponseMessage[] = [];

  socket.on('message', (data) => received.push(parse(String(data))));
  await once(socket, 'open');
  socket.send(stringify({ method: 'connectionParams', data: { token } }));

  const handle = {
    received,
    send: (message: TRPCClientOutgoingMessage) =>
      socket.send(stringify(message)),
    close: () => socket.close()
  };

  ports.push(handle);

  return handle;
};

const messages = (port: Port, id: number) =>
  port.received.filter((message) => message.id === id);

const data = <T>(port: Port, id: number): T[] =>
  messages(port, id).flatMap((message) =>
    'result' in message && message.result.type === 'data'
      ? [message.result.data as T]
      : []
  );

const subscribeIds = (
  port: Port,
  id: number,
  filters: Record<string, string> = {}
) =>
  port.send({
    id,
    method: 'subscription',
    params: {
      path: 'row.ids',
      input: {
        workspace: 'ws1',
        filters: { table: table.id, ...filters },
        early: true
      }
    }
  });

const column = (name: string, control: Field['control']) =>
  db
    .insert(fieldTable)
    .values({
      name,
      type: 'static',
      control,
      metadata: {},
      tableId: table.id,
      workspaceId: 'ws1'
    })
    .returning()
    .get();

beforeAll(async () => {
  config.database = path.join(
    await mkdtemp(path.join(os.tmpdir(), 'rowsurf-')),
    'rowsurf.sqlite'
  );
  config.tokens = { socket: 'socket', mcp: 'mcp' };
  db = openDb(config.database);

  db.insert(workspace).values({ id: 'ws1', name: 'RowSurf' }).run();

  table = db
    .insert(tableEntity)
    .values({ name: 'Leads', workspaceId: 'ws1' })
    .returning()
    .get();
  fields = {
    name: column('Name', 'text'),
    score: column('Score', 'number')
  };

  rows.sync(db, table.id);

  for (const [person, score] of people) {
    const { id } = db
      .insert(itemTable)
      .values({ workspaceId: 'ws1' })
      .returning()
      .get();

    rows.add(db, 'ws1', table.id, [id]);
    cells.write(db, fields.name, [{ item: id, value: person }]);
    cells.write(db, fields.score, [{ item: id, value: score }]);
    items[person] = id;
  }

  const entries = db.all<{ id: number; name: Person }>(
    sql.raw(`SELECT "id", "${fields.name.id}" AS "name" FROM "${table.id}"`)
  );

  ids = Object.fromEntries(
    entries.map(({ id, name }) => [name, id])
  ) as typeof ids;

  const server = createServer().listen(0, '127.0.0.1');

  await once(server, 'listening');
  port.listen(db, server);
  url = `ws://127.0.0.1:${(server.address() as AddressInfo).port}${
    listener.path
  }`;
});

afterEach(() => {
  ports.splice(0).forEach((port) => port.close());
  vi.restoreAllMocks();
});

afterAll(async () => {
  db.$client.close();
  await rm(path.dirname(config.database), {
    recursive: true,
    force: true
  });
});

describe('listen', () => {
  it('refuses a socket from another origin', async () => {
    const socket = new WebSocket(url, { origin: 'https://example.com' });

    await expect(once(socket, 'open')).rejects.toThrow(
      'Unexpected server response: 401'
    );
  });

  it.each([
    ['no token', { method: 'connectionParams', data: null }],
    ['the wrong token', { method: 'connectionParams', data: { token: 'x' } }],
    ["MCP's token", { method: 'connectionParams', data: { token: 'mcp' } }]
  ])('closes a socket that sends %s first', async (_, message) => {
    const socket = new WebSocket(url, { origin: 'app://rowsurf' });

    await once(socket, 'open');
    socket.send(stringify(message));

    expect((await once(socket, 'close'))[0]).toBe(1008);
  });

  it("lets Vite's pages in without the token in dev", async () => {
    config.origin = 'http://127.0.0.1:5173';

    const port = await open(config.origin, '');

    port.send({
      id: 1,
      method: 'query',
      params: { path: 'workspace.list', input: undefined }
    });

    await vi.waitFor(() => expect(messages(port, 1)).toHaveLength(1));
    delete config.origin;
  });
});

describe('connect', () => {
  it('returns data for a query', async () => {
    const port = await open();

    port.send({
      id: 1,
      method: 'query',
      params: { path: 'workspace.list', input: undefined }
    });

    await vi.waitFor(() => expect(messages(port, 1)).toHaveLength(1));
    expect(messages(port, 1)[0]).toEqual({
      id: 1,
      result: {
        type: 'data',
        data: [expect.objectContaining({ id: 'ws1' })]
      }
    });
  });

  it('returns the error shape on a refused mutation and masks internal errors', async () => {
    const port = await open();

    port.send({
      id: 1,
      method: 'mutation',
      params: {
        path: 'table.update',
        input: { workspace: 'ws1', id: table.id, name: '' }
      }
    });

    vi.spyOn(tables, 'remove').mockImplementationOnce(() => {
      throw new Error('secret');
    });
    port.send({
      id: 2,
      method: 'mutation',
      params: {
        path: 'table.remove',
        input: { workspace: 'ws1', id: table.id }
      }
    });

    await vi.waitFor(() =>
      expect(messages(port, 1).length + messages(port, 2).length).toBe(2)
    );

    expect(messages(port, 1)[0]).toEqual({
      id: 1,
      error: {
        code: -32600,
        message: expect.stringMatching(/^name: /),
        data: {
          code: 'BAD_REQUEST',
          httpStatus: 400,
          path: 'table.update'
        }
      }
    });
    expect(messages(port, 2)[0]).toEqual({
      id: 2,
      error: {
        code: -32603,
        message: 'Unable to process request',
        data: {
          code: 'INTERNAL_SERVER_ERROR',
          httpStatus: 500,
          path: 'table.remove'
        }
      }
    });
  });

  it('runs a subscription through start, data and stop', async () => {
    const port = await open();

    port.send({
      id: 1,
      method: 'subscription',
      params: { path: 'workspace.changes', input: { workspace: 'ws1' } }
    });

    await vi.waitFor(() =>
      expect(messages(port, 1)).toEqual([
        { id: 1, result: { type: 'started' } }
      ])
    );

    publish('ws1', 'table');
    publish('ws1', 'row', { id: table.id });
    publish('ws2', 'field');

    await vi.waitFor(() => expect(data(port, 1)).toHaveLength(1));
    expect(data(port, 1)).toEqual([{ topic: 'table' }]);

    port.send({ id: 1, method: 'subscription.stop' });

    await vi.waitFor(() =>
      expect(messages(port, 1).at(-1)).toEqual({
        id: 1,
        result: { type: 'stopped' }
      })
    );
    expect(events.listenerCount('ws1')).toBe(0);
  });

  it('stops active subscriptions when the port closes', async () => {
    const port = await open();

    port.send({
      id: 1,
      method: 'subscription',
      params: { path: 'workspace.changes', input: { workspace: 'ws1' } }
    });
    port.send({
      id: 2,
      method: 'subscription',
      params: { path: 'cell.patches', input: { workspace: 'ws1' } }
    });

    await vi.waitFor(() =>
      expect(
        messages(port, 1).length === 1 && messages(port, 2).length === 1
      ).toBe(true)
    );
    expect(events.listenerCount('ws1')).toBe(2);

    port.close();

    await vi.waitFor(() => expect(events.listenerCount('ws1')).toBe(0));
    const count = port.received.length;

    publish('ws1', 'table');
    expect(port.received).toHaveLength(count);
  });

  it('delivers row ids as an Int32Array in order', async () => {
    const port = await open();

    subscribeIds(port, 1, { sort: `${columns.path(fields.score.id)}-desc` });

    await vi.waitFor(() =>
      expect(data<Batch>(port, 1).at(-1)?.final).toBe(true)
    );

    const [batch, ...extra] = data<Batch>(port, 1);

    expect(extra).toEqual([]);
    expect(batch.ids).toBeInstanceOf(Int32Array);
    expect(Array.from(batch.ids)).toEqual([ids.eve, ids.ada, ids.max, ids.bob]);
  });

  it.each([
    ['rules', 'score', 'name'],
    ['sort', 'score', 'name'],
    ['search', 'name', 'score']
  ] as const)(
    're-runs row.ids on a write to a column its %s reads, and not on one to another',
    async (kind, dependency, other) => {
      const filters: Record<string, string> = (
        {
          rules: { rules: `and;${columns.path(fields.score.id)}:gt:1` },
          sort: { sort: `${columns.path(fields.score.id)}-asc` },
          search: { query: 'a' }
        } satisfies Record<'rules' | 'sort' | 'search', Record<string, string>>
      )[kind];
      const write = (field: Field) =>
        publish('ws1', 'cell', {
          cells: [
            { item: items.ada, field: field.id, state: 'done', value: null }
          ]
        });
      const port = await open();

      subscribeIds(port, 1, filters);
      await vi.waitFor(() => expect(data<Batch>(port, 1)).toHaveLength(1));

      write(fields[other]);

      const probe = await open();

      subscribeIds(probe, 1);
      await vi.waitFor(() => expect(data<Batch>(probe, 1)).toHaveLength(1));

      expect(data<Batch>(port, 1)).toHaveLength(1);

      write(fields[dependency]);

      await vi.waitFor(() => expect(data<Batch>(port, 1)).toHaveLength(2));
      expect(data<Batch>(port, 1)[1].final).toBe(true);
    }
  );

  it('batches cell patches for read rows until they are dropped', async () => {
    const port = await open();

    port.send({
      id: 1,
      method: 'subscription',
      params: { path: 'cell.patches', input: { workspace: 'ws1' } }
    });
    await vi.waitFor(() => expect(messages(port, 1)).toHaveLength(1));

    port.send({
      id: 2,
      method: 'query',
      params: {
        path: 'row.read',
        input: { workspace: 'ws1', table: table.id, ids: [ids.ada, ids.bob] }
      }
    });
    await vi.waitFor(() => expect(messages(port, 2)).toHaveLength(1));

    publish('ws1', 'cell', {
      cells: [
        { item: items.ada, field: fields.name.id, state: 'running' },
        { item: items.eve, field: fields.name.id, state: 'done', value: 'eva' }
      ]
    });
    publish('ws1', 'cell', {
      cells: [
        {
          item: items.ada,
          field: fields.name.id,
          state: 'done',
          value: 'ann',
          metadata: { reasoning: 'A guess' }
        },
        { item: items.bob, field: fields.score.id, state: 'done', value: 5 }
      ]
    });

    await vi.waitFor(() => expect(data<CellPatch[]>(port, 1)).toHaveLength(1));
    expect(data<CellPatch[]>(port, 1)[0]).toEqual([
      { item: items.ada, field: fields.name.id, state: 'done', value: 'ann' },
      { item: items.bob, field: fields.score.id, state: 'done', value: 5 }
    ]);

    port.send({
      id: 3,
      method: 'mutation',
      params: { path: 'row.drop', input: { items: [items.ada] } }
    });
    await vi.waitFor(() => expect(messages(port, 3)).toHaveLength(1));

    publish('ws1', 'cell', {
      cells: [
        { item: items.ada, field: fields.score.id, state: 'done', value: 6 },
        { item: items.bob, field: fields.score.id, state: 'done', value: 6 }
      ]
    });

    await vi.waitFor(() => expect(data<CellPatch[]>(port, 1)).toHaveLength(2));
    expect(data<CellPatch[]>(port, 1)[1]).toEqual([
      { item: items.bob, field: fields.score.id, state: 'done', value: 6 }
    ]);
  });
});
