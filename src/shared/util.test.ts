import { describe, it, expect } from 'vitest';

import {
  filterNullish,
  flatten,
  isEmpty,
  isWebUrl,
  parseJSON,
  partition,
  pick,
  prependHttps,
  unflatten
} from './util';

describe('isEmpty', () => {
  it('identifies empty values and keeps non-empty values', () => {
    for (const value of [undefined, null, '', [], {}])
      expect(isEmpty(value)).toBe(true);

    for (const value of [0, 42, false, new Date(), () => {}, 'hello', { a: 1 }])
      expect(isEmpty(value)).toBe(false);

    expect(isEmpty('hello', undefined)).toBe(true);
    expect(isEmpty('hello', 'world')).toBe(false);
  });
});

describe('filterNullish', () => {
  it('removes null and undefined while keeping falsy values', () => {
    expect(
      filterNullish({ a: 1, b: null, c: undefined, d: 0, e: false, f: '' })
    ).toEqual({ a: 1, d: 0, e: false, f: '' });
  });
});

describe('pick', () => {
  it('picks specified keys', () => {
    expect(pick({ a: 1, b: 2, c: 3 }, 'a', 'c')).toEqual({ a: 1, c: 3 });
    expect(pick({ a: 1 })).toEqual({});
  });
});

describe('partition', () => {
  it('splits array by predicate', () => {
    expect(partition([1, 2, 3, 4, 5], (n) => n % 2 === 0)).toEqual([
      [2, 4],
      [1, 3, 5]
    ]);
    expect(partition([], () => true)).toEqual([[], []]);
  });
});

describe('parseJSON', () => {
  it('parses strings, passes through parsed values, and returns fallback on error or null', () => {
    expect(parseJSON('{"a":1}')).toEqual({ a: 1 });
    expect(parseJSON('not json', null)).toBeNull();
    expect(parseJSON('bad')).toEqual({});
    expect(parseJSON([1, 2], [])).toEqual([1, 2]);
    expect(parseJSON(null, null)).toBeNull();
  });
});

describe('flatten', () => {
  it('keeps each value under the path to it, nested keys and list positions joined by dots', () => {
    expect(
      flatten(
        {
          total: 12,
          data: { company: 'Acme', tags: ['a', 'b'], empty: [] },
          lead: null
        },
        []
      )
    ).toEqual([
      ['total', 12],
      ['data.company', 'Acme'],
      ['data.tags.0', 'a'],
      ['data.tags.1', 'b'],
      ['lead', null]
    ]);
  });
});

describe('unflatten', () => {
  it('nests keys joined by dots, a later key winning, without touching the prototype', () => {
    expect(
      JSON.stringify(
        unflatten([
          ['email', 'ada@acme.com'],
          ['custom', 'x'],
          ['custom.webhookUrl', 'https://example.com/hook'],
          ['__proto__.polluted', 'yes']
        ])
      )
    ).toBe(
      JSON.stringify({
        email: 'ada@acme.com',
        custom: { webhookUrl: 'https://example.com/hook' },
        ['__proto__']: { polluted: 'yes' }
      })
    );
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
});

describe('prependHttps', () => {
  it('prepends https, strips trailing delimiters, and returns undefined on empty', () => {
    expect(prependHttps('google.com')).toBe('https://google.com');
    expect(prependHttps('https://google.com')).toBe('https://google.com');
    expect(prependHttps('http://google.com')).toBe('http://google.com');
    expect(prependHttps('google.com/')).toBe('https://google.com');
    expect(prependHttps('google.com?')).toBe('https://google.com');
    expect(prependHttps('google.com#')).toBe('https://google.com');
    expect(prependHttps('')).toBeUndefined();
  });
});

describe('isWebUrl', () => {
  it('accepts http and https URLs with a top-level domain', () => {
    expect(isWebUrl('https://example.com/hook')).toBe(true);
    expect(isWebUrl('http://api.example.co.uk')).toBe(true);
  });

  it('rejects hosts without one, other protocols, and what is not a URL', () => {
    expect(isWebUrl('https://nope')).toBe(false);
    expect(isWebUrl('https://localhost/hook')).toBe(false);
    expect(isWebUrl('https://10.0.0.5/hook')).toBe(false);
    expect(isWebUrl('ftp://example.com')).toBe(false);
    expect(isWebUrl('not a url')).toBe(false);
  });
});
