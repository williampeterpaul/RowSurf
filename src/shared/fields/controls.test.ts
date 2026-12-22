import { describe, expect, it } from 'vitest';

import { controls } from './controls';
import { id } from '@/shared/testing/id';

describe('object', () => {
  const metadata = {
    properties: [
      { id: id(1), name: 'Round', control: 'text' },
      { id: id(2), name: 'Raised', control: 'number' }
    ]
  };

  it('asks a run for its properties by name, and holds them by id', () => {
    const schema = controls.object.schema(metadata);

    expect(schema.parse({ Round: 'Seed', Raised: null })).toEqual({
      [id(1)]: 'Seed',
      [id(2)]: null
    });
    expect(() => schema.parse(null)).toThrow();
  });

  it('displays what it holds by name', () => {
    expect(controls.object.display({ [id(1)]: 'Seed' }, metadata)).toEqual({
      Round: 'Seed',
      Raised: null
    });
    expect(controls.object.display(null, metadata)).toBeNull();
  });
});
