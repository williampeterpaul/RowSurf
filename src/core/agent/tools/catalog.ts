import { z } from 'zod';

import { ref } from '@/shared/schema';
import { registry } from '@/core/vendors/registry';
import { defineTool } from './types';

const integration = ref.integration.describe(
  'The Treg or Deepline account, by its ID from integration_list'
);

const search = defineTool({
  name: 'catalog_search',
  title: 'Search a catalog',
  description:
    "Search a Treg or Deepline account's catalog for the tools an enrichment column can run, best match first, each with its ID and name.",
  capability: 'read',
  openWorld: true,

  input: z.object({
    integration,
    query: z
      .string()
      .describe('What the tool should do, such as find a work email')
  }),

  async execute(db, _scope, { integration, query }) {
    return { tools: await registry.catalog(db, integration).search(query) };
  }
});

const get = defineTool({
  name: 'catalog_get',
  title: 'Get a tool from a catalog',
  description:
    "Get one tool from a Treg or Deepline account's catalog by its ID, with the inputs it takes.",
  capability: 'read',
  openWorld: true,

  input: z.object({
    integration,
    id: z.string().describe("The tool's ID from catalog_search")
  }),

  async execute(db, _scope, { integration, id }) {
    return { tool: await registry.catalog(db, integration).get(id) };
  }
});

export default [search, get];
