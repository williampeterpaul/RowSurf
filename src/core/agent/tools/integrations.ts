import { z } from 'zod';

import { ref } from '@/shared/schema';
import service from '@/core/services/integrations';
import { registry } from '@/core/vendors/registry';
import { defineTool } from './types';

const list = defineTool({
  name: 'integration_list',
  title: 'List integrations',
  description:
    "List the app's integrations, which every workspace shares: API keys, accounts and HTTP connections, each with its ID, provider, name, an HTTP connection's base URL, and the features integration_query takes for it.",
  capability: 'read',

  input: service.schemas.list,

  async execute(db, _scope, input) {
    const { data, count } = service.list(db, {
      ...input,
      take: input.take ?? 10
    });

    return {
      count,
      integrations: data.map(({ id, provider, name, endpoint }) => ({
        id,
        provider,
        name,
        ...(endpoint && { endpoint }),
        features: Object.keys(registry.providers[provider] ?? {})
      }))
    };
  }
});

const query = defineTool({
  name: 'integration_query',
  title: 'Query an integration',
  description:
    'Query an integration live at its provider for one of its features, such as its campaigns or lists, each with its ID and name.',
  capability: 'read',
  openWorld: true,

  input: z.object({
    id: ref.integration,
    feature: z
      .enum(registry.features)
      .describe('One of its features from integration_list')
  }),

  async execute(db, _scope, { id, feature }) {
    return { [feature]: await registry.query(db, id, feature) };
  }
});

export default [list, query];
