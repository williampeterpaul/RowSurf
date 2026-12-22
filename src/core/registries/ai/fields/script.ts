import { z } from 'zod';

const tasks = {
  formula:
    'Turn the description into one JavaScript expression that gives, for the row, the value OUTPUT asks for.',
  condition:
    'Turn the description into one JavaScript expression that is true when the column should run on the row, and false when the row should be skipped.'
};

const system = (type: keyof typeof tasks) => ({
  role: 'You write the JavaScript that works out a value for each row of a spreadsheet, from a description of it.',
  task: tasks[type],
  rules: [
    "Read the row only through the tokens the description names, written exactly as given and never inside quotes, such as {{field:<id>}}. INPUTS gives each one's JSON Schema, titled with its name; any of them is null when empty.",
    "Give a value OUTPUT's JSON Schema allows, or null when there is no value to give.",
    "Match a value against its enum or the format in its description exactly as written, such as a country's full name, and compare free text case-insensitively.",
    'Treat null and empty text as having no value, and use optional chaining on text and objects, so an empty value never throws.',
    'Write a single expression, with no statements, declared functions, comments, randomness or network calls.',
    'ATTEMPT, when given, is code you wrote for this before and why it was turned down: write it again without that mistake.'
  ]
});

const schema = z.object({
  code: z.string().max(4000).describe('The JavaScript expression.')
});

export const script = { system, schema };
