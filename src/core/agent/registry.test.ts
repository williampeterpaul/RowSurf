import { beforeAll, describe, expect, it } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';

import type { Database } from '@/core/database';
import { admin } from '@/core/testing/mocks';

import { mcp } from './mcp';
import { tools } from './tools';

const db = {} as Database;

type Node = Record<string, unknown>;

const walk = (node: unknown, visit: (node: Node) => void): void => {
  if (Array.isArray(node)) return node.forEach((one) => walk(one, visit));
  if (!node || typeof node !== 'object') return;

  visit(node as Node);
  Object.values(node).forEach((one) => walk(one, visit));
};

describe('mcp', () => {
  let entries: Awaited<ReturnType<Client['listTools']>>['tools'];

  beforeAll(async () => {
    const [a, b] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: 'test', version: '1.0.0' });

    await Promise.all([mcp.server(db, admin).connect(a), client.connect(b)]);
    entries = (await client.listTools()).tools;
  });

  it('serves every workspace tool, each taking an object', () => {
    expect(entries.map((t) => t.name)).toEqual(tools.map((t) => t.name));
    for (const one of entries) expect(one.inputSchema.type).toBe('object');
  });

  it('names each tool as a noun and a verb, with a title and a description', () => {
    for (const one of entries) {
      expect(one.name).toMatch(/^[a-z]+_[a-z]+$/);
      expect(one.title).toBeTruthy();
      expect(one.description).toBeTruthy();
    }
  });

  it('keeps the whole list within its budget', () => {
    const size = entries.reduce(
      (n, one) =>
        n +
        (one.description ?? '').length +
        JSON.stringify(one.inputSchema).length,
      0
    );

    expect(size).toBeLessThanOrEqual(100_000);
  });

  it('inlines every schema, and describes every parameter', () => {
    for (const one of entries) {
      expect(JSON.stringify(one.inputSchema)).not.toContain('$ref');

      for (const [name, property] of Object.entries(
        one.inputSchema.properties ?? {}
      ))
        expect(
          (property as Node).description,
          `${one.name}.${name}`
        ).toBeTruthy();
    }
  });

  it('says which tool each ID comes from', () => {
    for (const one of entries)
      walk(one.inputSchema, (node) => {
        if (node.format === 'uuid')
          expect(
            entries.some(({ name }) => String(node.description).includes(name)),
            `${one.name}: ${node.description}`
          ).toBe(true);
      });
  });
});
