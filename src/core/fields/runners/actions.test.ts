import { describe, expect, it } from 'vitest';

import { id } from '@/shared/testing/id';

import { actions } from './actions';

/** What the request asks for a row with the name given. */
const request = (metadata: Record<string, unknown>, name: unknown = 'ada') =>
  JSON.parse(
    actions.action_http.render(
      { id: id(1), type: 'action_http', metadata } as never,
      {
        item: id(9),
        row: [
          { key: `field:${id(4)}`, label: 'Name', value: name },
          {
            key: `field:${id(2)}`,
            label: 'Lookup',
            value: { total: 3, tags: ['a'] }
          },
          { key: `field:${id(3)}`, label: 'Score', value: 42 }
        ],
        context: { tone: 'warm' }
      }
    )
  );

const render = (metadata: Record<string, unknown>) => request(metadata).content;

describe('HTTP request', () => {
  it('fills the JSON written from the row, a string that is only a variable with its value as it is', () => {
    expect(
      render({
        method: 'POST',
        format: 'json',
        body: JSON.stringify({
          name: `{{field:${id(4)}}}`,
          intro: `Hi {{field:${id(4)}}}, {{context:tone}}`,
          score: `{{field:${id(3)}}}`,
          lookup: [`{{field:${id(2)}}}`],
          title: `{{field:${id(5)}}}`,
          note: ' as typed ',
          blank: '',
          count: 2,
          live: true,
          none: null
        })
      })
    ).toEqual({
      name: 'ada',
      intro: 'Hi ada, warm',
      score: 42,
      lookup: [{ total: 3, tags: ['a'] }],
      title: null,
      note: ' as typed ',
      blank: '',
      count: 2,
      live: true,
      none: null
    });
  });

  it('fills the JSON written for a query too', () => {
    expect(
      render({
        method: 'GET',
        format: 'json',
        body: `{"q": "{{field:${id(4)}}}"}`
      })
    ).toEqual({ q: 'ada' });
  });

  it('fills the pairs instead for a form, or an action written before JSON', () => {
    const pairs = {
      content: [{ key: ' name ', value: `{{field:${id(4)}}}` }],
      body: '{"other": 1}'
    };

    for (const metadata of [
      { method: 'POST', ...pairs },
      { method: 'GET', format: 'form', ...pairs }
    ])
      expect(render(metadata)).toEqual({ name: 'ada' });
  });

  it('fills the path from the row, each value encoded to stay within its segment', () => {
    const person = (name: unknown) =>
      request(
        { method: 'GET', path: `/people/{{field:${id(4)}}}`, content: [] },
        name
      ).path;

    expect(person('a/b c?d#e')).toBe('/people/a%2Fb%20c%3Fd%23e');
    expect(person(0)).toBe('/people/0');
  });
});
