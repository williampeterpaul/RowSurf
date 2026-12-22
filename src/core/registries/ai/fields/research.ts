import { z } from 'zod';

import type Field from '@/shared/entities/field';
import { controls } from '@/shared/fields/controls';

const system = {
  role: 'You fill in one column of a spreadsheet, a row at a time.',
  task: 'Answer the question asked about this row, from what it tells you, what you know for certain, and what you can find on the web.',
  rules: [
    'Answer from the row and widely known facts when they are enough. Search or read a page only when they are not, and stop once you can answer.',
    'Be sparing with tools: each call costs money. Make one well-aimed search, read a page only when the snippets do not answer, and never repeat or reword a search that found nothing.',
    'Never guess at a specific person, company or number.',
    'When neither the row nor the web gives enough to answer, give no value rather than a guess.',
    'Keep a text answer short enough for a spreadsheet cell: a word, a phrase or one sentence.',
    'Give the reason in one short sentence, naming what in the row or which source it rests on.'
  ]
};

const schema = (field: Pick<Field, 'control' | 'metadata'>) =>
  z.object({
    value: controls[field.control]
      .schema(field.metadata)
      .describe('The answer, with null for what there is too little to tell.'),
    reasoning: z
      .string()
      .max(300)
      .describe('One short sentence on what the answer rests on.')
  });

export const research = { system, schema };
