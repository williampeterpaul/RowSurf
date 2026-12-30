import { z } from 'zod';

import type Field from '@/shared/entities/field';
import { controls } from '@/shared/fields/controls';
import { definition } from '@/shared/fields/definition';
import { types } from '@/shared/fields/types';
import { ref } from '@/shared/schema';

const prompt =
  'What it works out for each row, in words. Put what it reads in braces: a column to its left as {{field:<id>}}, an AI context entry as {{context:<key>}}';

const name = z.string().min(1).max(200).describe('What to call it');

const variant = (type: Field['type']) => {
  const { metadata } = types[type];
  const settings = z.object({
    ...metadata.shape,
    ...('prompt' in metadata.shape && {
      prompt: (metadata.shape.prompt as z.ZodString).describe(prompt)
    }),
    ...(types[type].controls.some((control) => control === 'select') && {
      options: controls.select.metadata.shape.options.optional()
    }),
    ...(types[type].controls.some((control) => control === 'object') && {
      properties: controls.object.metadata.shape.properties.optional()
    })
  });

  return z
    .object({
      name,
      type: z.literal(type),
      control: z.enum(types[type].controls).describe('What it holds'),
      metadata: metadata.safeParse({}).success ? settings.optional() : settings,
      ...(types[type].runnable && {
        condition: definition.condition.optional()
      })
    })
    .describe(`${types[type].name}: ${types[type].description}`);
};

const keys = Object.keys(controls) as [Field['control'], ...Field['control'][]];

const column = z
  .discriminatedUnion(
    'type',
    (Object.keys(types) as Field['type'][]).map(variant) as [
      ReturnType<typeof variant>,
      ...ReturnType<typeof variant>[]
    ]
  )
  .describe('The column: what fills it in, what it holds, and its settings');

export const schemas = {
  list: z.object({
    table: ref.table.describe(
      'The table whose columns to list, by its ID from table_list'
    )
  }),
  column,
  create: z
    .object({
      table: ref.table,
      condition: definition.condition.optional()
    })
    .and(column),
  ensure: z.object({ table: ref.table, headers: z.array(z.string().max(200)) }),
  update: z.object({
    id: ref.column,
    name: name.optional(),
    control: z
      .enum(keys)
      .optional()
      .describe('What it holds, of what its type allows'),
    metadata: z
      .record(z.string(), z.unknown())
      .optional()
      .describe(
        'Changes to its settings, merged into what it has, as column_create takes them'
      ),
    condition: definition.condition.optional(),
    move: z
      .number()
      .int()
      .min(0)
      .optional()
      .describe("Where to put it among the table's columns, from 0 at the left")
  })
};
