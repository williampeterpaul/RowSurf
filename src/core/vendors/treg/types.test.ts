import { expect, it } from 'vitest';

import { schema } from './types';

it("lists the tools that look something up, not those that act on the user's own account", () => {
  const results = [
    { id: 'find', kind: 'data', scope: 'any_account', async: null },
    { id: 'route', kind: 'routed', scope: '', async: null },
    { id: 'send', kind: 'action', scope: 'own_account', async: null },
    { id: 'delete', kind: 'data', scope: 'own_account', async: null },
    { id: 'poll', kind: 'utility', scope: 'any_account', async: null },
    { id: 'crawl', kind: 'data', scope: 'any_account', async: { job: true } }
  ].map((result) => ({
    ...result,
    name: 'Name',
    summary: 'Summary',
    provider_display: 'Acme'
  }));

  expect(schema.search.parse({ results })).toEqual([
    { id: 'find', name: 'Acme: Name' },
    { id: 'route', name: 'Acme: Summary' }
  ]);
});
