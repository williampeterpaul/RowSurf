import { describe, expect, it } from 'vitest';

import type { Row } from '@/shared/entities/row';
import { columnsExport } from '@/shared/export/columns';

import { csv } from './csv';

const row = (entity: Partial<Row>) => entity as Row;

describe('csv', () => {
  it('writes a header, then a line per row, quoting what needs it', () => {
    const columns = [
      columnsExport.resolve('field-f1', [
        { id: 'f1', name: 'Name', control: 'text', metadata: {} }
      ]),
      columnsExport.resolve('field-f2', [
        { id: 'f2', name: 'Company', control: 'text', metadata: {} }
      ]),
      columnsExport.resolve('field-f3', [
        { id: 'f3', name: 'Fit', control: 'boolean', metadata: {} }
      ])
    ].flatMap((column) => column ?? []);

    const rows = [
      row({
        cells: [
          { field: 'f1', value: 'Ada Lovelace' },
          { field: 'f2', value: 'Acme, Inc.' },
          { field: 'f3', value: true }
        ] as never
      }),
      row({ cells: [{ field: 'f1', value: 'say "hi"' }] as never })
    ];

    expect(csv.format(columns, rows)).toBe(
      '\uFEFFName,Company,Fit\r\n' +
        'Ada Lovelace,"Acme, Inc.",Yes\r\n' +
        '"say ""hi""",,\r\n'
    );
  });

  it('defuses text a spreadsheet would run as a formula, but not numbers', () => {
    const columns = [
      columnsExport.resolve('field-f1', [
        { id: 'f1', name: 'Name', control: 'text', metadata: {} }
      ]),
      columnsExport.resolve('field-f2', [
        { id: 'f2', name: 'Score', control: 'number', metadata: {} }
      ])
    ].flatMap((c) => c ?? []);

    const rows = [
      row({
        cells: [
          { field: 'f1', value: '=HYPERLINK("x")' },
          { field: 'f2', value: -3 }
        ] as never
      })
    ];

    expect(csv.format(columns, rows)).toBe(
      '\uFEFFName,Score\r\n"\'=HYPERLINK(""x"")",-3\r\n'
    );
  });

  it("gives the day the row was added and its item's ID", () => {
    const columns = ['added', 'item.id'].flatMap(
      (id) => columnsExport.resolve(id, []) ?? []
    );

    const rows = [
      row({
        createdAt: new Date('2026-11-15T09:30:00.000Z'),
        item: { id: 'i1' } as never
      })
    ];

    expect(csv.format(columns, rows)).toBe(
      '\uFEFFAdded,Row ID\r\n2026-11-15,i1\r\n'
    );
  });

  it("writes an object column's properties by name", () => {
    const columns = [
      columnsExport.resolve('field-f2', [
        {
          id: 'f2',
          name: 'Funding',
          control: 'object',
          metadata: {
            properties: [
              { id: 'p1', name: 'Round', control: 'text' },
              { id: 'p2', name: 'Raised', control: 'number' }
            ]
          }
        }
      ])
    ].flatMap((column) => column ?? []);
    const entry = row({
      cells: [{ field: 'f2', value: { p1: 'Seed', p2: 2 } }] as never
    });

    expect(csv.format(columns, [entry])).toBe(
      '\uFEFFFunding\r\nRound: Seed; Raised: 2\r\n'
    );
  });

  it('leaves out columns it does not know', () => {
    expect(columnsExport.resolve('field-add', [])).toBeUndefined();
  });
});
