import { z } from 'zod';

import { NotFound } from '@/core/errors';
import { ref } from '@/shared/schema';
import service from '@/core/services/context';
import { defineTool } from './types';

const list = defineTool({
  name: 'context_list',
  title: 'List AI context',
  description:
    "List the workspace's AI context, what AI should know about it: each entry's key, name, markdown text and avatar link.",
  capability: 'read',

  input: z.object({}),

  async execute(db, scope) {
    const entries = Object.entries(service.get(db, scope)).map(
      ([key, entry]) => ({ key, ...entry })
    );

    return { count: entries.length, entries };
  }
});

const create = defineTool({
  name: 'context_create',
  title: 'Add AI context',
  description:
    "Add an entry to the workspace's AI context, which a column's prompt reads as {{context:<key>}}. Returns its key. To change an entry, use context_update.",
  capability: 'write',

  input: service.schemas.create,

  async execute(db, scope, input) {
    return service.create(db, scope, input);
  }
});

const update = defineTool({
  name: 'context_update',
  title: 'Change AI context',
  description:
    "Change an entry of the workspace's AI context by its key. value replaces the whole text: to change part of it, start from its text in context_list. name renames the entry. Columns that read the entry go stale for column_run to redo.",
  capability: 'write',

  input: service.schemas.update,

  async execute(db, scope, input) {
    const { metadata } = service.update(db, scope, input);

    return { key: input.key, ...metadata[input.key] };
  }
});

const remove = defineTool({
  name: 'context_delete',
  title: 'Delete AI context',
  description: "Delete an entry from the workspace's AI context by its key.",
  capability: 'destructive',

  input: z.object({ key: ref.context }),

  async preview(db, scope, { key }) {
    const context = service.get(db, scope);

    if (!Object.hasOwn(context, key)) throw new NotFound('Context entry', key);

    return { target: { key, ...context[key] } };
  },

  async execute(db, scope, { key }) {
    service.remove(db, key, scope);

    return { key, deleted: true };
  }
});

export default [list, create, update, remove];
