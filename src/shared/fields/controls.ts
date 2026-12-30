import { v7 } from 'uuid';
import { z } from 'zod';

import type { Scalar, Value } from '@/shared/entities/cell';
import type Field from '@/shared/entities/field';
import { uuid } from '@/shared/schema';

export const scalars = ['text', 'number', 'boolean', 'select'] as const;

/** What a field holds: what it keeps in its metadata, a value typed in, and a value a run gives. */
export interface Control {
  /** Its keys in a field's metadata, checked and cleaned. */
  metadata: z.ZodObject;
  /** A value typed in as the control holds it, or undefined when it is not one. */
  parse: (
    value: unknown,
    metadata: Record<string, unknown>
  ) => Value | undefined;
  display: (value: Value, metadata: Record<string, unknown>) => Value;
  /** What a run's response must be. */
  schema: (metadata: Record<string, unknown>) => z.ZodTypeAny;
}

export type Property = {
  id: string;
  name: string;
  control: (typeof scalars)[number];
  options?: string[];
};

// Each option once, trimmed, and none empty.
const options = z
  .array(z.string().trim().max(100), {
    error: 'A select column needs options'
  })
  .max(50)
  .transform((options) => [...new Set(options.filter(Boolean))])
  .refine((options) => options.length > 0, 'A select column needs options');

const base = {
  id: uuid('Kept from column_list when changing a property').optional(),
  name: z.string().trim().min(1, 'A property needs a name').max(60)
};

const property = z.discriminatedUnion('control', [
  z.object({ ...base, control: z.enum(['text', 'number', 'boolean']) }),
  z.object({ ...base, control: z.literal('select'), options })
]);

export const controls: Record<Field['control'], Control> = {
  text: {
    metadata: z.object({}),
    parse: (value) => String(value).trim().slice(0, 2000) || null,
    display: (value) => value,
    schema: () => z.string().max(2000).nullable()
  },
  number: {
    metadata: z.object({}),
    parse: (value) => {
      const number = Number(value);
      return Number.isFinite(number) ? number : undefined;
    },
    display: (value) => value,
    schema: () => z.number().nullable()
  },
  boolean: {
    metadata: z.object({}),
    parse: (value) => (typeof value === 'boolean' ? value : undefined),
    display: (value) => value,
    schema: () => z.boolean().nullable()
  },
  select: {
    metadata: z.object({
      options: options.describe('Its choices, as select holds one of them')
    }),
    parse: (value, { options }) =>
      (options as string[] | undefined)?.includes(String(value))
        ? String(value)
        : undefined,
    display: (value) => value,
    // Claude can return an option with its capitals changed.
    schema: ({ options }) =>
      z.preprocess(
        (value) =>
          (options as string[]).find(
            (option) => option.toLowerCase() === String(value).toLowerCase()
          ) ?? value,
        z.enum(options as [string, ...string[]]).nullable()
      )
  },
  object: {
    metadata: z.object({
      properties: z
        .array(property, { error: 'A column needs properties' })
        .min(1, 'A column needs properties')
        .max(20, 'Use at most 20 properties')
        .refine(
          (properties) =>
            new Set(properties.map(({ name }) => name)).size ===
            properties.length,
          'Each property needs its own name'
        )
        .transform((properties) =>
          properties.map(({ id, ...property }) => ({
            ...property,
            id: id ?? v7()
          }))
        )
        .describe(
          "What it returns for each row, as object holds them: each property's name, the only description of it the AI gets beyond the prompt, what it holds, and a select property's options"
        )
    }),
    parse: () => undefined,
    display: (value, { properties }) =>
      value == null
        ? null
        : Object.fromEntries(
            (properties as Property[]).map(({ id, name }) => [
              name,
              (value as Record<string, Scalar>)[id] ?? null
            ])
          ),
    schema: ({ properties }) =>
      z
        .object(
          Object.fromEntries(
            (properties as Property[]).map((property) => [
              property.name,
              controls[property.control].schema(property)
            ])
          )
        )
        .transform((response) =>
          Object.fromEntries(
            (properties as Property[]).map(({ id, name }) => [
              id,
              response[name]
            ])
          )
        )
  },
  json: {
    metadata: z.object({}),
    parse: () => undefined,
    display: (value) => value,
    schema: () => z.record(z.string(), z.unknown())
  }
};

/** What an object or json field's value holds: the properties the field was given, or the value's keys. */
export const properties = (
  { control, metadata }: Pick<Field, 'control' | 'metadata'>,
  value: Value
): Property[] =>
  control === 'object'
    ? (metadata.properties as Property[])
    : Object.entries(value ?? {}).map(([key, entry]) => ({
        id: key,
        name: key,
        control:
          typeof entry === 'number'
            ? 'number'
            : typeof entry === 'boolean'
            ? 'boolean'
            : 'text'
      }));
