import { describe, it, expect } from 'vitest';

import { id } from '@/shared/testing/id';

import { definition, downstream, upstream } from './definition';
import { token } from './prompt';
import { references } from './types';

const ref = (n: number) => token.field(id(n));

describe('upstream and downstream', () => {
  const research = (n: number, prompt: string) => ({
    id: id(n),
    type: 'research' as const,
    metadata: { prompt },
    condition: null
  });
  const fields = [
    { id: id(1), type: 'static' as const, metadata: {}, condition: null },
    research(2, `From ${ref(1)}`),
    research(3, `From ${ref(2)} and ${ref(1)}`),
    research(4, 'From {{context:tone}}'),
    research(5, `From ${ref(99)}`)
  ];

  it('follows what a field reads, and what that reads in turn', () => {
    expect(
      upstream
        .walk(fields, references.field(fields[2]), references.field)
        .sort()
    ).toEqual([id(1), id(2)]);
    expect(
      upstream.walk(fields, references.field(fields[1]), references.field)
    ).toEqual([id(1)]);
    expect(
      upstream.walk(fields, references.field(fields[3]), references.field)
    ).toEqual([]);
    expect(
      upstream.walk(fields, references.field(fields[4]), references.field)
    ).toEqual([]);
  });

  it('follows what reads a field, and what reads those in turn', () => {
    expect(downstream.walk(fields, id(1), references.field).sort()).toEqual([
      id(2),
      id(3)
    ]);
    expect(downstream.walk(fields, id(2), references.field)).toEqual([id(3)]);
    expect(downstream.walk(fields, id(3), references.field)).toEqual([]);
  });
});

describe('shift', () => {
  const field = (n: number, position: number, prompt = '{{context:tone}}') => ({
    id: id(n),
    position,
    type: 'research' as const,
    metadata: { prompt },
    condition: null
  });
  const fields = [field(1, 0), field(3, 1), field(4, 2, `From ${ref(3)}`)];
  const ids = (moved?: { id: string }[]) => moved?.map(({ id }) => id);

  it('puts a column at an index, renumbered', () => {
    expect(ids(definition.shift(fields, id(1), 2))).toEqual([
      id(3),
      id(4),
      id(1)
    ]);
    expect(ids(definition.shift(fields, id(1), 1))).toEqual([
      id(3),
      id(1),
      id(4)
    ]);
    expect(
      definition.shift(fields, id(1), 1)?.map(({ position }) => position)
    ).toEqual([0, 1, 2]);
  });

  it('keeps a column right of what it reads', () => {
    expect(definition.shift(fields, id(4), 0)).toBeUndefined();
    expect(definition.shift(fields, id(3), 2)).toBeUndefined();
  });
});
