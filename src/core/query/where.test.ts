import { describe, it, expect } from 'vitest';
import { z } from 'zod';

import { id } from '@/shared/testing/id';

import { rows, toolbar } from './where';

const params = {
  query: 'agency',
  table: id(1),
  dateAdded: '2026-03-01..2026-03-01',
  rules: `or;field.${id(6)}:exact:GB,US;field.${id(7)}:gte:500`,
  sort: `field.${id(5)}-asc`
};

describe('rows', () => {
  it('refuses a blank table', () => {
    expect(rows.safeParse({ table: '' }).success).toBe(false);
  });
});

describe('toolbar', () => {
  it('leaves out a period’s blank ends', () => {
    expect(
      toolbar.rows.parse({ table: id(1), dateAdded: '..2026-03-01' })
    ).toEqual({
      table: id(1),
      dateAdded: { to: new Date('2026-03-02T00:00:00.000Z') }
    });
    expect(
      toolbar.rows.parse({ table: id(1), dateAdded: '2026-03-01..' })
    ).toEqual({
      table: id(1),
      dateAdded: { from: new Date('2026-03-01T00:00:00.000Z') }
    });
  });
  it('reads what the toolbar writes', () => {
    expect(toolbar.rows.parse(params)).toEqual({
      query: 'agency',
      table: id(1),
      dateAdded: {
        from: new Date('2026-03-01T00:00:00.000Z'),
        to: new Date('2026-03-02T00:00:00.000Z')
      },
      rules: {
        operator: 'or',
        rules: [
          { member: `field.${id(6)}`, operator: 'exact', target: ['GB', 'US'] },
          { member: `field.${id(7)}`, operator: 'gte', target: 500 }
        ]
      },
      sort: { by: `field.${id(5)}`, order: 'asc' }
    });
  });

  it('writes back what it reads', () => {
    expect(z.encode(toolbar.rows, toolbar.rows.parse(params))).toEqual(params);
  });

  it('leaves out what is empty', () => {
    expect(
      toolbar.rows.parse({ table: id(1), query: '', rules: '', sort: '' })
    ).toEqual({ table: id(1) });
  });

  it('names what it cannot read', () => {
    const issues = (q: Record<string, string>) =>
      toolbar.rows
        .safeParse({ table: id(1), ...q })
        .error?.issues.map(({ path }) => path[0]);

    expect(issues({ table: 'Leads' })).toEqual(['table']);
    expect(issues({ dateAdded: 'last week' })).toEqual(['dateAdded']);
    expect(issues({ rules: `field.${id(6)}:roughly:GB` })).toEqual(['rules']);
    expect(issues({ rules: `field.${id(6)}:exact` })).toEqual(['rules']);
    expect(issues({ rules: `field.${id(7)}:gt:many` })).toEqual(['rules']);
    expect(issues({ sort: 'loudest-desc' })).toEqual(['sort']);
  });

  it('sorts rows by date', () => {
    expect(toolbar.rows.parse({ table: id(1), sort: 'date-asc' }).sort).toEqual(
      { by: 'date', order: 'asc' }
    );
  });
});
