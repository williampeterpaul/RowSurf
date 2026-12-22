/** The files rows can be imported from, by name. */
const pattern = /\.(csv|tsv|xlsx)$/i;

/** The letters and marks Western text holds beyond ASCII. */
const letters =
  /[áàâäãåæçéèêëíìîïñóòôöõøœßúùûüÿÁÀÄÅÆÇÉÈÊÍÑÓÖØÚÜ‘’“”„–—…•€®™°]/g;

const count = (text: string, characters: RegExp) =>
  text.match(characters)?.length ?? 0;

/** A file's text: UTF-8, or when most of it beyond ASCII isn't, whichever encoding Excel saves a CSV in, on Windows or on a Mac, gives more letters. */
const decode = (data: ArrayBuffer): string => {
  const text = new TextDecoder().decode(data);
  const replacements = count(text, /\uFFFD/g);

  // The second count takes seconds on a large file in another alphabet, so it's only made when there are replacements.
  if (!replacements || replacements <= count(text, /[^\0-\x7F\uFFFD]/g))
    return text;

  const textWindows = new TextDecoder('windows-1252').decode(data);
  const textMac = new TextDecoder('macintosh').decode(data);

  return count(textMac, letters) > count(textWindows, letters)
    ? textMac
    : textWindows;
};

/** Rows of cells from a file's text; a quoted cell keeps its delimiters, newlines and doubled quotes. */
const split = (text: string, delimiter: string): string[][] => {
  const rows: string[][] = [[]];
  let cell = '';
  let quoted = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];

    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"' && !cell) quoted = true;
    else if (char === delimiter) {
      rows[rows.length - 1].push(cell);
      cell = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i++;
      rows[rows.length - 1].push(cell);
      rows.push([]);
      cell = '';
    } else cell += char;
  }

  rows[rows.length - 1].push(cell);

  return rows;
};

/** A CSV's cells, split by whichever delimiter splits its first line into the most. Excel writes semicolons where commas mark decimals, so there a number's comma becomes a point. */
const parse = (text: string): string[][] => {
  const [line] = text.match(/.*/)!;
  const [delimiter] = [',', ';', '\t'].sort(
    (a, b) => split(line, b)[0].length - split(line, a)[0].length
  );
  const rows = split(text, delimiter);

  return delimiter === ';'
    ? rows.map((row) =>
        row.map((cell) =>
          /^[-\s\d.]+,\d+\s*$/.test(cell)
            ? cell.replace(/\./g, '').replace(',', '.')
            : cell
        )
      )
    : rows;
};

/** The columns a file's first line names and the rows below it, blank ones left out; a workbook's are those of its first sheet, its values as a CSV writes them. */
const read = async (
  file: File
): Promise<{ headers: string[]; lines: string[][] }> => {
  // Loaded when first needed, and without the workers the pages' policy refuses.
  const { readSheet } = await import('read-excel-file/universal-single-thread');
  const [headers = [], ...lines] = /\.xlsx$/i.test(file.name)
    ? (await readSheet(file)).map((row) =>
        row.map((value) =>
          value instanceof Date
            ? value.toISOString().replace('T00:00:00.000Z', '')
            : String(value ?? '')
        )
      )
    : /\.tsv$/i.test(file.name)
    ? split(decode(await file.arrayBuffer()), '\t')
    : parse(decode(await file.arrayBuffer()));

  return {
    headers,
    lines: lines.filter((line) => line.some((cell) => cell.trim()))
  };
};

export const sheet = { pattern, read };
