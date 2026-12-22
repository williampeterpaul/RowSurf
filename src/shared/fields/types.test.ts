import { describe, expect, it } from 'vitest';

import { types } from './types';
import { id } from '@/shared/testing/id';

describe('action references', () => {
  it('finds the columns and context entries picked for its keys, not the keys themselves', () => {
    for (const type of [
      'action_webhook',
      'action_http',
      'action_instantly',
      'action_smartlead',
      'action_heyreach',
      'action_hubspot',
      'action_lemlist',
      'action_plusvibe'
    ] as const)
      expect(
        types[type].references({
          content: [
            { key: `note {{field:${id(4)}}}`, value: 'Hi' },
            { key: 'fit', value: `{{field:${id(3)}}}` },
            { key: 'voice', value: '{{context:tone}}' },
            { key: 'none', value: '' }
          ]
        })
      ).toEqual({
        fields: [id(3)],
        context: ['tone']
      });
  });

  it('reads the JSON an action writes, and its pairs when it writes those', () => {
    const content = [{ key: 'name', value: `{{field:${id(1)}}}` }];
    const body = `{"fit": "{{field:${id(3)}}}", "voice": "{{context:tone}}"}`;

    expect(
      types.action_http.references({ format: 'json', content, body })
    ).toEqual({ fields: [id(3)], context: ['tone'] });
    expect(
      types.action_http.references({ format: 'form', content, body })
    ).toEqual({ fields: [id(1)], context: [] });
  });

  it('reads the path of an HTTP request too', () => {
    expect(
      types.action_http.references({
        path: `/people/{{field:${id(2)}}}?v={{context:version}}`,
        format: 'json',
        body: `{"fit": "{{field:${id(3)}}}"}`
      })
    ).toEqual({ fields: [id(2), id(3)], context: ['version'] });
  });

  it('finds none in an action not set up yet', () => {
    expect(types.action_webhook.references({})).toEqual({
      fields: [],
      context: []
    });
  });
});

describe('property', () => {
  const source = {
    control: 'object' as const,
    metadata: {
      properties: [
        {
          id: id(1),
          name: 'Round',
          control: 'select',
          options: ['Seed', 'Series A']
        },
        { id: id(2), name: 'Raised', control: 'number' }
      ]
    }
  };

  it('takes its name and type from the property it shows, and nothing once that is gone', () => {
    expect(
      types.property.compute.field({ field: id(3), property: id(1) }, source)
    ).toEqual({
      name: 'Round',
      control: 'select',
      metadata: { field: id(3), property: id(1), options: ['Seed', 'Series A'] }
    });
    expect(
      types.property.compute.field({ field: id(3), property: id(9) }, source)
    ).toBeUndefined();
  });

  it('leaves a column showing a key of a json column named and typed as it is', () => {
    expect(
      types.property.compute.field(
        { field: id(3), property: 'data.company' },
        { control: 'json', metadata: {} }
      )
    ).toEqual({});
  });

  it('holds its property as its own type holds it', () => {
    const raised = {
      control: 'text' as const,
      metadata: { field: id(3), property: id(2) }
    };

    expect(
      types.property.compute.cell(raised, { [id(1)]: 'Seed', [id(2)]: 2 })
    ).toBe('2');
    expect(
      types.property.compute.cell(raised, { [id(1)]: 'Seed', [id(2)]: null })
    ).toBeNull();
    expect(types.property.compute.cell(raised, null)).toBeNull();
  });
});
