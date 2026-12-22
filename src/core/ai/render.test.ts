import { describe, it, expect } from 'vitest';

import { render } from './render';

describe('render', () => {
  it('formats uppercase sections for strings, YAML objects, and null', () => {
    expect(render({ note: 'hello world' })).toBe('NOTE:\nhello world');
    expect(
      render({
        a: 'first',
        b: { key: 'value' },
        c: null
      })
    ).toBe('A:\nfirst\n\nB:\nkey: value\n\nC:\nnull');
  });

  it('skips empty values and returns empty string for empty input', () => {
    expect(render({ a: 'valid', b: '', c: 'also valid' })).toBe(
      'A:\nvalid\n\nC:\nalso valid'
    );
    expect(render({})).toBe('');
  });
});
