import { z } from 'zod';

import type Field from '@/shared/entities/field';
import type { Script } from '@/shared/entities/field';

const pattern = /\{\{\s*(field:[0-9a-f-]{36}|context:[a-z0-9_-]+)\s*\}\}/g;

const delimiters: Record<string, string> = {
  "'": "'",
  '"': '"',
  '`': '`',
  '/': '/',
  '[': ']'
};

const isQuoted = (code: string): boolean => {
  const matcher = new RegExp(pattern.source, 'y');
  const stack: string[] = [];
  let position = 0;

  for (let i = 0; i < code.length; i++) {
    const delimiter = stack.at(-1);
    const close = delimiter ? delimiters[delimiter] : undefined;

    matcher.lastIndex = i;

    if (close) {
      if (matcher.test(code)) return true;
      if (code[i] === '\\' || (delimiter === '`' && code.startsWith('${', i))) {
        if (code[i] === '$') stack.push('{');
        i++;
        matcher.lastIndex = i;
        if (matcher.test(code)) return true;
      } else if (code[i] === close) stack.pop();
      else if (delimiter === '/' && code[i] === '[') stack.push('[');
    } else if (matcher.test(code)) i = matcher.lastIndex - 1;
    else if (code.startsWith('//', i)) {
      i = code.includes('\n', i) ? code.indexOf('\n', i) : code.length;
      continue;
    } else if (code.startsWith('/*', i)) {
      i = code.includes('*/', i) ? code.indexOf('*/', i) + 1 : code.length;
      continue;
    } else if (code[i] === "'" || code[i] === '"' || code[i] === '`')
      stack.push(code[i]);
    else if (
      code[i] === '/' &&
      !/([\w$)\]}'"`]|\+\+|--)$/.test(code.slice(0, position))
    )
      stack.push('/');
    else if (code[i] === '{') stack.push('{');
    else if (code[i] === '}' && delimiter === '{') stack.pop();

    if (code[i]?.trim()) position = i + 1;
  }

  return false;
};

/** A value as a prompt writes it, or nothing when there is none. */
const format = (value: unknown): string => {
  if (value == null) return '';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === 'object' && !Array.isArray(value))
    return Object.entries(value)
      .filter(([, property]) => property != null)
      .map(([name, property]) => `${name}: ${format(property)}`)
      .join('; ');

  return String(value);
};

/**
 * A prompt names its inputs in braces: `{{field:<id>}}` the value of another
 * column, `{{context:<key>}}` an entry of the workspace's AI context. What a
 * field depends on is read off its prompt, so the two can never disagree.
 */
export const token = {
  pattern,
  field: (id: Field['id']): string => `{{field:${id}}}`,
  context: (key: string): string => `{{context:${key}}}`,
  /** The prompt with its tokens filled in from `values`, keyed `field:<id>` or `context:<key>`. */
  fill: (text: string, values: Record<string, unknown>): string =>
    text.replace(pattern, (_, name: string) => format(values[name])).trim(),
  isQuoted
};

export type References = {
  fields: Field['id'][];
  context: string[];
};

export const references = {
  /** The fields and context entries a prompt reads, each once, in the order they appear. */
  prompt: (text?: string | null): References => {
    const names = [
      ...new Set([...(text ?? '').matchAll(pattern)].map(([, name]) => name))
    ];

    return {
      fields: names
        .filter((name) => name.startsWith('field:'))
        .map((name) => name.slice('field:'.length)),
      context: names
        .filter((name) => name.startsWith('context:'))
        .map((name) => name.slice('context:'.length))
    };
  },
  merge: (...entries: References[]): References => ({
    fields: [...new Set(entries.flatMap(({ fields }) => fields))],
    context: [...new Set(entries.flatMap(({ context }) => context))]
  }),
  script: (entry?: Script | null): References =>
    references.prompt(entry?.prompt ?? entry?.code)
};

const script = z
  .object(
    {
      prompt: z
        .string()
        .trim()
        .max(4000)
        .optional()
        .describe(
          'What it works out, in words, reading columns to its left in braces as a prompt does; its code is written from this on saving'
        ),
      code: z
        .string()
        .trim()
        .max(4000)
        .default('')
        .describe(
          'A JavaScript expression reading columns to its left in braces, never quoted, such as {{field:<id>}} > 50, each as its JSON value or null; written from prompt when that is given'
        ),
      hash: z
        .string()
        .max(64)
        .optional()
        .describe(
          'Kept from column_list, so a description saved or copied unchanged keeps its code'
        )
    },
    { error: 'Describe it, or write its JavaScript' }
  )
  .superRefine((value, ctx) => {
    const { fields } = references.script(value);

    if (!fields.length)
      ctx.addIssue({
        code: 'custom',
        message: 'It needs to read a column',
        path: [value.prompt === undefined ? 'code' : 'prompt']
      });
    else if (value.prompt === undefined && isQuoted(value.code))
      ctx.addIssue({
        code: 'custom',
        message: 'Use a column as a value, outside quotes',
        path: ['code']
      });
  });

export const prompt = { format, script };
