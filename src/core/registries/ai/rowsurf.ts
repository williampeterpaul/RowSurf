export const rowsurf = {
  about:
    "RowSurf is a spreadsheet on the user's computer whose columns can work out each row's value: AI research on the web, AI classification, formulas, and calls to the APIs the user has keys for, paced to their rate limits.",
  approach: [
    'A table holds rows, and a row can be in several, each with its own columns and values: added to another, it brings a copy of its values into columns of the same name. A route sends the rows a view matches into another table once their cells have run.',
    'A Manual column holds what is typed, pasted or imported. The other columns run on each row, reading the columns to their left and the AI context.',
    "What follows exactly from a row's other columns is a Formula's job, since it costs nothing; Classify and Research are for judgement and what the row doesn't say."
  ],
  workflow: [
    "Look at the table's columns with column_list, then add what's missing with column_create.",
    'Try a new column on about 10 rows from row_list, given to column_run as items. When its job finishes, read those rows again and show the user what it gave.',
    'If some are wrong, change the column with column_update and try the same rows again. Once they look right, run the column without items: it leaves the rows already done.'
  ],
  rules: [
    "Keep prompts short: say what's judged or wanted, and only the distinctions that change a value. When values come out wrong, reword the prompt rather than adding rules to it.",
    "Action columns send rows out of RowSurf, which can't be undone from here: ask the user before running one, even on a few rows.",
    "AI and API columns spend the user's own API credit: before running one on many rows, say how many it covers.",
    "Before writing prompts that rely on what the user does, read the workspace's AI context with context_list, and offer to save anything lasting the user shares there."
  ]
};
