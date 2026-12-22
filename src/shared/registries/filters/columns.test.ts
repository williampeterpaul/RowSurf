import { describe, it, expect } from 'vitest';

import { columns } from './columns';
import { id } from '@/shared/testing/id';

describe('id', () => {
  it('reads the field a member names, and none from any other member', () => {
    expect(columns.id(columns.path(id(12)))).toBe(id(12));
    expect(columns.id('country')).toBeUndefined();
    expect(columns.id('field.x')).toBeUndefined();
  });
});

describe('members', () => {
  it("offers each column by its control, a select's options and yes or no for a boolean", () => {
    const [fit, hot, score, note] = columns.members([
      {
        id: id(1),
        name: 'Fit',
        type: 'decision',
        control: 'select',
        metadata: { options: ['Yes', 'No'] }
      },
      {
        id: id(2),
        name: 'Hot',
        type: 'static',
        control: 'boolean',
        metadata: {}
      },
      {
        id: id(3),
        name: 'Score',
        type: 'research',
        control: 'number',
        metadata: {}
      },
      { id: id(4), name: 'Note', type: 'static', control: 'text', metadata: {} }
    ]);

    expect(fit).toEqual({
      member: `field.${id(1)}`,
      label: 'Fit',
      group: 'Custom',
      control: 'select',
      options: [
        { value: 'Yes', label: 'Yes' },
        { value: 'No', label: 'No' }
      ]
    });
    expect(hot).toMatchObject({
      control: 'select',
      options: [
        { value: 'true', label: 'Yes' },
        { value: 'false', label: 'No' }
      ]
    });
    expect(score).toMatchObject({ control: 'number' });
    expect(note).toMatchObject({ control: 'text' });
  });
});
