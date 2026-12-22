import { describe, expect, it } from 'vitest';

import { clipboard } from './clipboard';

const column = (control: string, options?: string[]) =>
  ({ control, metadata: options ? { options } : {} } as never);

describe('read', () => {
  it('clears a cell for a blank, whatever its type', () => {
    expect(clipboard.read(column('number'), '  ')).toBeNull();
  });

  it('reads numbers with their separators, and refuses words', () => {
    expect(clipboard.read(column('number'), '1,234.5')).toBe(1234.5);
    expect(clipboard.read(column('number'), 'many')).toBeUndefined();
  });

  it('reads the ways a sheet writes yes and no', () => {
    expect(clipboard.read(column('boolean'), 'TRUE')).toBe(true);
    expect(clipboard.read(column('boolean'), '✓')).toBe(true);
    expect(clipboard.read(column('boolean'), 'No')).toBe(false);
    expect(clipboard.read(column('boolean'), 'maybe')).toBeUndefined();
  });

  it("takes a select's own option, whatever its case, and nothing else", () => {
    const fit = column('select', ['Good fit', 'Poor fit']);

    expect(clipboard.read(fit, 'good FIT')).toBe('Good fit');
    expect(clipboard.read(fit, 'Great')).toBeUndefined();
  });

  it('trims text', () => {
    expect(clipboard.read(column('text'), '  Warm ')).toBe('Warm');
  });
});

describe('text', () => {
  it('copies a value as it reads, a list joined, and nothing for an object', () => {
    expect(clipboard.text(null)).toBe('');
    expect(clipboard.text(12)).toBe('12');
    expect(clipboard.text(['a', 'b'])).toBe('a, b');
    expect(clipboard.text({ id: 1 })).toBeUndefined();
  });
});
