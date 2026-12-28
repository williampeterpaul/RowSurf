import { describe, it, expect, vi, beforeEach } from 'vitest';

import type { AddressInfo } from 'net';
import { z } from 'zod';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';

import { config } from '@/core/config';
import type { Database } from '@/core/database';

import { BadRequest } from '@/core/errors';
import { events } from '@/core/realtime';
import { admin } from '@/core/testing/mocks';

import { defineTool } from './tools/types';

const execute = vi.fn();

vi.mock('./tools', () => ({
  tools: [
    defineTool({
      name: 'thing_list',
      title: 'List things',
      description: 'List things.',
      capability: 'read',
      input: z.object({ take: z.number().nullish() }),
      execute: (...a) => execute(...a)
    }),
    defineTool({
      name: 'thing_delete',
      title: 'Delete a thing',
      description: 'Delete a thing.',
      capability: 'destructive',
      input: z.object({ id: z.string() }),
      execute: (...a) => execute(...a)
    }),
    defineTool({
      name: 'thing_purge',
      title: 'Purge a thing',
      description: 'Purge a thing.',
      capability: 'destructive',
      input: z.object({ id: z.string() }),
      preview: async (_db, _scope, { id }) => ({ target: { id } }),
      execute: (...a) => execute(...a)
    })
  ]
}));

import { mcp } from './mcp';

const db = {} as Database;

const connect = async () => {
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'test', version: '1.0.0' });

  await Promise.all([mcp.server(db, admin).connect(a), client.connect(b)]);

  return client;
};

describe('mcp', () => {
  beforeEach(() => {
    execute.mockReset();
  });

  it("refuses the window's token", async () => {
    config.tokens = { socket: 'socket', mcp: 'mcp' };

    const server = await mcp.listen(db, 0);
    const { port } = server.address() as AddressInfo;
    const response = await fetch(`http://127.0.0.1:${port}/api/mcp/ws1`, {
      headers: { authorization: 'Bearer socket' }
    });

    expect(response.status).toBe(401);
    server.close();
  });

  it('lists every tool with its capability as hints', async () => {
    const { tools } = await (await connect()).listTools();

    expect(tools.map((t) => [t.name, t.title, t.annotations])).toEqual([
      [
        'thing_list',
        'List things',
        { readOnlyHint: true, destructiveHint: false, openWorldHint: false }
      ],
      [
        'thing_delete',
        'Delete a thing',
        { readOnlyHint: false, destructiveHint: true, openWorldHint: false }
      ],
      [
        'thing_purge',
        'Purge a thing',
        { readOnlyHint: false, destructiveHint: true, openWorldHint: false }
      ]
    ]);
    expect(tools[1].inputSchema).toMatchObject({
      type: 'object',
      properties: { id: { type: 'string' } },
      required: ['id']
    });
  });

  it('runs a tool in the caller’s scope', async () => {
    execute.mockResolvedValue({ id: 'x', type: 'formula' });

    const emit = vi.spyOn(events, 'emit');

    const result = await (
      await connect()
    ).callTool({
      name: 'thing_list',
      arguments: { take: 5 }
    });

    expect(execute).toHaveBeenCalledWith(db, expect.objectContaining(admin), {
      take: 5
    });
    expect(result.isError).toBe(false);
    expect(result.content).toEqual([
      { type: 'text', text: '{"id":"x","type":"formula"}' }
    ]);
    expect(emit).toHaveBeenCalledWith(admin.workspace, {
      topic: 'tool',
      data: { tool: 'thing_list', type: 'formula' }
    });
  });

  it('passes on what an API error says', async () => {
    execute.mockRejectedValue(new BadRequest('No such thing'));

    const result = await (
      await connect()
    ).callTool({
      name: 'thing_delete',
      arguments: { id: 'x' }
    });

    expect(result.isError).toBe(true);
    expect(result.content).toEqual([{ type: 'text', text: 'No such thing' }]);
  });

  it('names what is wrong with what the model sent', async () => {
    const result = await (
      await connect()
    ).callTool({ name: 'thing_delete', arguments: { id: 7 } });

    expect(execute).not.toHaveBeenCalled();
    expect(result.isError).toBe(true);
    expect(JSON.stringify(result.content)).toContain('id');
  });

  it('returns what a tool would do until the user agrees', async () => {
    execute.mockResolvedValue({ id: 'x', purged: true });

    const client = await connect();
    const { tools } = await client.listTools();

    expect(
      tools.find(({ name }) => name === 'thing_purge')!.inputSchema.properties
    ).toHaveProperty('confirm');
    expect(
      await client.callTool({ name: 'thing_purge', arguments: { id: 'x' } })
    ).toMatchObject({
      content: [
        {
          type: 'text',
          text: '{"confirm":{"required":true,"target":{"id":"x"}}}'
        }
      ]
    });
    expect(execute).not.toHaveBeenCalled();

    await client.callTool({
      name: 'thing_purge',
      arguments: { id: 'x', confirm: true }
    });

    expect(execute).toHaveBeenCalledWith(db, expect.anything(), { id: 'x' });
  });

  it('hides what anything else says', async () => {
    execute.mockRejectedValue(new Error('connection string leaked'));

    const result = await (
      await connect()
    ).callTool({
      name: 'thing_delete',
      arguments: { id: 'x' }
    });

    expect(result.content).toEqual([
      { type: 'text', text: 'Unable to process request' }
    ]);
  });
});
