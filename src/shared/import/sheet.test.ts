import { describe, expect, it } from 'vitest';

import { sheet } from './sheet';

/** A CSV whose text has one byte a character, as every encoding but UTF-8 here does. */
const csv = (text: string) =>
  new File([Uint8Array.from(text, (char) => char.charCodeAt(0))], 'leads.csv');

describe('read', () => {
  it('reads the letters of a CSV Excel saved, on Windows or on a Mac', async () => {
    const lines = [['José']];

    expect((await sheet.read(csv('Name\nJos\xe9'))).lines).toEqual(lines);
    expect((await sheet.read(csv('Name\nJos\x8e'))).lines).toEqual(lines);
  });

  it('keeps reading UTF-8 past a character cut short', async () => {
    expect((await sheet.read(csv('Name\nJos\xc3\xa9\nRen\xc3'))).lines).toEqual(
      [['José'], ['Ren\uFFFD']]
    );
  });

  it('splits by the semicolons Excel writes where a comma marks decimals, which it reads as points', async () => {
    expect(
      await sheet.read(
        csv('Name;"Place, country";Size\nAda;"a;b";-1.234,5\nBob;c, d;1 234,5')
      )
    ).toEqual({
      headers: ['Name', 'Place, country', 'Size'],
      lines: [
        ['Ada', 'a;b', '-1234.5'],
        ['Bob', 'c, d', '1 234.5']
      ]
    });
  });

  it('keeps the newlines and quotes inside a quoted cell, and blank cells, leaving out blank rows', async () => {
    expect(
      await sheet.read(
        csv('Name\tSize\tNotes\r\n"two\nlines"\t\t"say ""hi"""\r\n\t\t\r\n')
      )
    ).toEqual({
      headers: ['Name', 'Size', 'Notes'],
      lines: [['two\nlines', '', 'say "hi"']]
    });
  });

  it('splits by commas past a semicolon in a name', async () => {
    expect(await sheet.read(csv('Name,Notes; more\nAda,"1,5"'))).toEqual({
      headers: ['Name', 'Notes; more'],
      lines: [['Ada', '1,5']]
    });
  });
});
