import { describe, it, expect } from 'vitest';

import { slugify } from './format';

describe('slugify', () => {
  it('lowercases, removes diacritics, strips special characters, and falls back on empty', () => {
    expect(slugify('Hello World')).toBe('hello-world');
    expect(slugify('café résumé')).toBe('cafe-resume');
    expect(slugify('price $100!')).toBe('price-100');
    expect(slugify('')).toBe('custom');
  });
});
