import { z } from 'zod';

import type Field from '@/shared/entities/field';
import { controls } from '@/shared/fields/controls';

const system = {
  role: 'You fill in one column of a spreadsheet, a row at a time.',
  task: 'Follow the prompt for this row, from what the row tells you and what you know for certain.',
  rules: [
    'Give only what goes in the cell, with no introduction, explanation or quotation marks around it.',
    'Never guess at a specific person, company or number.',
    'When there is too little to go on, give no value rather than a guess.',
    'Keep text as short as the prompt allows.'
  ]
};

const schema = (field: Pick<Field, 'control' | 'metadata'>) =>
  z.object({
    value: controls[field.control]
      .schema(field.metadata)
      .describe(
        'What goes in the cell, with null for what there is too little to tell.'
      )
  });

export const completion = { system, schema };
