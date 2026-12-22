import { z } from 'zod';

import type Field from '@/shared/entities/field';

import { controls } from './controls';
import { prompt, type References } from './prompt';
import { references, types } from './types';

type Node = Pick<Field, 'id' | 'type' | 'metadata' | 'condition'>;

type Relation = (field: Node) => References;

const schema = (field: Pick<Field, 'type' | 'control'>): z.ZodObject =>
  types[field.type].metadata.safeExtend(controls[field.control].metadata.shape);

const condition = prompt.script
  .nullable()
  .describe(
    'Runs it only on the rows this holds for, skipping the rest without counting them; null runs it on every row'
  );

export const upstream = {
  list: <T extends Node>(fields: T[], from: References): T[] =>
    fields.filter(({ id }) => from.fields.includes(id)),
  walk: (fields: Node[], start: References, relation: Relation): string[] => {
    const ids = new Set<string>();
    const visit = (from: References) => {
      for (const dependency of upstream.list(fields, from))
        if (!ids.has(dependency.id)) {
          ids.add(dependency.id);
          visit(relation(dependency));
        }
    };

    visit(start);

    return [...ids];
  },

  run: (fields: Field[], start: References): string[] => {
    const ids = upstream.walk(fields, start, (field) =>
      field.condition ? references.condition(field) : references.setting(field)
    );

    return fields
      .filter(({ id, runnable }) => runnable && ids.includes(id))
      .map(({ id }) => id);
  }
};

export const downstream = {
  list: <T extends Node>(
    fields: T[],
    ids: string[],
    relation: Relation
  ): T[] => {
    const selection = fields.filter(({ id }) => ids.includes(id));

    return fields.filter(
      (field) => upstream.list(selection, relation(field)).length > 0
    );
  },
  walk: (fields: Node[], id: string, relation: Relation): string[] => {
    const ids = new Set<string>();
    const visit = (at: string) => {
      for (const field of downstream.list(fields, [at], relation))
        if (!ids.has(field.id)) {
          ids.add(field.id);
          visit(field.id);
        }
    };

    visit(id);
    ids.delete(id);

    return [...ids];
  }
};

/**
 * A table's fields in the order the grid shows them, with one put at `index`, renumbered; nothing
 * when a column would then read one to its right.
 */
const shift = <T extends Node & Pick<Field, 'position'>>(
  fields: T[],
  id: string,
  index: number
): T[] | undefined => {
  const field = fields.find((entry) => entry.id === id)!;
  const order = fields.filter((entry) => entry !== field);
  order.splice(index, 0, field);

  const lookup = new Map(order.map((entry, i) => [entry.id, i]));

  return order.every((entry, i) =>
    references.field(entry).fields.every((ref) => (lookup.get(ref) ?? -1) < i)
  )
    ? order.map((entry, position) => ({ ...entry, position }))
    : undefined;
};

export const definition = { schema, condition, shift };
