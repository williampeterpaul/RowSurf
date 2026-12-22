import { expect, it } from 'vitest';

import { id } from '@/shared/testing/id';

import { enrichments } from './enrichments';

const render = (item: number, values: unknown[]) =>
  enrichments.enrichment_treg.render(
    {
      id: id(1),
      type: 'enrichment_treg',
      metadata: {
        content: [
          { key: 'query', value: `{{field:${id(2)}}} in {{context:place}}` },
          { key: 'domains', value: `{{field:${id(3)}}}` },
          { key: 'limit', value: '5' }
        ]
      }
    } as never,
    {
      item: id(item),
      row: values.map((value, i) => ({
        key: `field:${id(i + 2)}`,
        label: 'Column',
        value
      })),
      context: { place: 'London' }
    }
  );

it('asks a tool for what the row fills its inputs with, the same for every row that fills them the same', () => {
  const payload = render(8, ['CEO', ['acme.com', 'acme.io']]);

  expect(JSON.parse(payload)).toEqual({
    query: 'CEO in London',
    domains: ['acme.com', 'acme.io'],
    limit: '5'
  });
  expect(render(9, ['CEO', ['acme.com', 'acme.io']])).toBe(payload);
  expect(render(9, ['CTO', ['acme.com', 'acme.io']])).not.toBe(payload);
});
