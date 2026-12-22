import type { Database } from '@/core/database';
import { BadRequest } from '@/core/errors';
import type { Outcome } from '@/core/fields/runners/types';
import type { ToolInput } from '@/shared/enrichments/shared';
import type { Scalar } from '@/shared/entities/cell';
import { flatten, parseJSON } from '@/shared/util';

type Content = Record<string, unknown>;

export type Handler<S> = (
  db: Database,
  settings: S,
  content: Content
) => Promise<Outcome>;

/** A value as trimmed text, a list or object as its JSON. */
const text = (value: unknown): string => {
  if (value == null) return '';

  return typeof value === 'object'
    ? JSON.stringify(value)
    : String(value).trim();
};

/** Text as the type an input takes. */
const cast = (value: string, types: string[]): unknown => {
  if (types.includes('string')) return value;

  const data = parseJSON<unknown>(value, value);

  // A value that isn't a list goes to an input that takes one as its only entry.
  return types.includes('array') && !Array.isArray(data) ? [value] : data;
};

/** What the row gives each of a tool's inputs, leaving out the blank ones. */
const values = (inputs: ToolInput[], content: Content): Content => {
  const result: Content = {};

  for (const { key, types, required } of inputs) {
    const value = text(content[key]);

    if (value) result[key] = cast(value, types);
    else if (required) throw new BadRequest(`The tool needs ${key}`);
  }

  return result;
};

/** A response as a cell holds it: up to 100 of its values, each under its path. */
const response = (data: unknown): Record<string, Scalar> => {
  const isRecord =
    data !== null && typeof data === 'object' && !Array.isArray(data);

  const entries = flatten(isRecord ? data : { result: data }, [])
    .slice(0, 100)
    .map(([key, value]) => [
      key,
      typeof value === 'string' ? value.slice(0, 2000) : value
    ]);

  return Object.fromEntries(entries);
};

export const enrichments = { values, response };
