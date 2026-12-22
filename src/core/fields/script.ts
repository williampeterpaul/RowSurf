import { createHash } from 'crypto';
import { z } from 'zod';

import type { Database } from '@/core/database';
import type Field from '@/shared/entities/field';
import type { Script } from '@/shared/entities/field';
import { render } from '@/core/ai/render';
import { openaiApi } from '@/core/ai/openai/api';
import { BadRequest } from '@/core/errors';
import { script } from '@/core/registries/ai/fields/script';
import { controls } from '@/shared/fields/controls';
import { downstream } from '@/shared/fields/definition';
import { prompt, token } from '@/shared/fields/prompt';
import { references } from '@/shared/fields/types';

import { sandbox } from './sandbox';

type Request = {
  description: string;
  inputs: Record<string, { title: string; [key: string]: unknown }>;
  output: Record<string, unknown>;
  attempt?: { code: string; error: string };
};

const types = {
  formula: {
    script: (field: Pick<Field, 'metadata'>) =>
      field.metadata.script as Script | undefined,
    output: (field: Pick<Field, 'control' | 'metadata'>) =>
      controls[field.control].schema(field.metadata)
  },
  condition: {
    script: (field: Pick<Field, 'condition'>) => field.condition,
    output: () => controls.boolean.schema({})
  }
};

type Type = keyof typeof types;

const buildSource = (code: string): string => `(values) => (
${code
  .trim()
  .replace(/^return\s+/, '')
  .replace(/;+$/, '')
  .replace(
    token.pattern,
    (_, name: string) => `values[${JSON.stringify(name)}]`
  )}
)`;

const buildSchema = (schema: z.ZodType): Record<string, unknown> => {
  const { $schema: _, ...shape } = z.toJSONSchema(schema, { io: 'input' });

  return shape;
};

const createRequest = (
  type: Type,
  description: string,
  field: Pick<Field, 'control' | 'metadata'>,
  columns: Pick<Field, 'id' | 'name' | 'control' | 'metadata'>[]
): Request => {
  const { fields, context } = references.prompt(description);

  return {
    description,
    inputs: Object.fromEntries([
      ...columns
        .filter(({ id }) => fields.includes(id))
        .map(({ id, name, control, metadata }) => [
          token.field(id),
          { title: name, ...buildSchema(controls[control].schema(metadata)) }
        ]),
      ...context.map((key) => [
        token.context(key),
        { title: key, ...buildSchema(z.string()) }
      ])
    ]),
    output: buildSchema(types[type].output(field))
  };
};

const hashRequest = (type: Type, request: Request): string =>
  createHash('sha256')
    .update(
      JSON.stringify([
        type,
        request.description,
        request.output,
        Object.entries(request.inputs)
          .sort(([a], [b]) => (a < b ? -1 : 1))
          .map(([key, { title: _, ...shape }]) => [key, shape])
      ])
    )
    .digest('hex');

const writeCode = async (
  db: Database,
  type: Type,
  request: Request
): Promise<string> => {
  const { code } = await openaiApi.object(
    db,
    render(script.system(type)),
    script.schema,
    render(request),
    {
      // OpenAI refuses to write summaries for an organization it hasn't verified.
      providerOptions: {
        openai: { reasoningEffort: 'low', reasoningSummary: null }
      }
    }
  );

  return code
    .trim()
    .replace(/^```\w*|```$/g, '')
    .trim();
};

const validateScript = async (value: Script): Promise<string | undefined> => {
  const result = prompt.script.safeParse({ code: value.code });
  const names = [...(value.prompt ?? value.code).matchAll(token.pattern)].map(
    ([, key]) => key
  );
  const tokens = [...value.code.matchAll(token.pattern)]
    .filter(([, key]) => !names.includes(key))
    .map(([match]) => match);

  if (!result.success) return result.error.issues[0].message;

  if (tokens.length)
    return `It reads ${tokens.join(', ')}, which its description doesn't name`;

  const response = await sandbox.compile(buildSource(value.code));

  if ('error' in response)
    return `It isn't valid JavaScript: ${response.error}`;
};

const resolveScript = async (
  db: Database,
  type: Type,
  field: Pick<Field, 'name' | 'control' | 'metadata' | 'condition'>,
  entity: Pick<Field, 'metadata' | 'condition'> | null,
  columns: Field[]
): Promise<Script> => {
  const name = `${field.name}'s ${type}`;
  const input = types[type].script(field)!;

  if (input.prompt === undefined) {
    const error = await validateScript({ code: input.code });
    if (error) throw new BadRequest(`${name}: ${error}`);

    return { code: input.code };
  }

  const request = createRequest(type, input.prompt, field, columns);
  const hash = hashRequest(type, request);
  const match = [entity && types[type].script(entity), input].find(
    (entry) => entry?.code && entry.hash === hash
  );
  const value = {
    prompt: input.prompt,
    code: match?.code ?? (await writeCode(db, type, request)),
    hash
  };
  const errorFirst = match ? undefined : await validateScript(value);
  const result = errorFirst
    ? {
        ...value,
        code: await writeCode(db, type, {
          ...request,
          attempt: { code: value.code, error: errorFirst }
        })
      }
    : value;
  const errorFinal = await validateScript(result);

  if (errorFinal) throw new BadRequest(`${name}: ${errorFinal}`);

  return result;
};

const resolve = async <
  T extends Pick<Field, 'name' | 'control' | 'metadata' | 'condition'>
>(
  db: Database,
  field: T,
  entity: Pick<Field, 'metadata' | 'condition'> | null,
  columns: Field[]
): Promise<T> => ({
  ...field,
  metadata: field.metadata.script
    ? {
        ...field.metadata,
        script: await resolveScript(db, 'formula', field, entity, columns)
      }
    : field.metadata,
  condition:
    field.condition &&
    (await resolveScript(db, 'condition', field, entity, columns))
});

/** A copy of a column whose code was written for the ids of the columns it copies, hashed again for its own, so saving it keeps the code. */
const rehash = (field: Field, columns: Field[]): Field => {
  const hash = (type: Type) => {
    const value = types[type].script(field);

    return value?.prompt === undefined
      ? value
      : {
          ...value,
          hash: hashRequest(
            type,
            createRequest(type, value.prompt, field, columns)
          )
        };
  };

  return {
    ...field,
    metadata: { ...field.metadata, script: hash('formula') },
    condition: hash('condition') ?? null
  };
};

/** The columns whose described condition or formula reads any of the given ones, with their code written again where what they read changed shape. */
const rewrite = async <T extends Field>(
  db: Database,
  ids: Field['id'][],
  columns: T[]
): Promise<T[]> => {
  const entries = Object.values(types);
  const dependents = downstream.list(columns, ids, (field) =>
    references.merge(
      ...entries.map((entry) => references.prompt(entry.script(field)?.prompt))
    )
  );
  const entities = await Promise.all(
    dependents.map((column) => resolve(db, column, column, columns))
  );

  return entities.filter(
    (entity, index) =>
      JSON.stringify(entries.map((entry) => entry.script(entity))) !==
      JSON.stringify(entries.map((entry) => entry.script(dependents[index])))
  );
};

/** A column's control, settings and code as text, to tell whether any changed. */
const serialize = (
  field: Pick<Field, 'control' | 'metadata' | 'condition'>
): string =>
  JSON.stringify([
    field.control,
    { ...field.metadata, script: types.formula.script(field)?.code },
    types.condition.script(field)?.code
  ]);

/** The values the code reads, each null when there is none. */
const pick = (
  code: string,
  values: Record<string, unknown>
): Record<string, unknown> =>
  Object.fromEntries(
    [...code.matchAll(token.pattern)].map(([, name]) => [
      name,
      values[name] ?? null
    ])
  );

const evaluate = (
  code: string,
  values: Record<string, unknown>
): Promise<{ value: unknown } | { error: string }> =>
  sandbox.run(buildSource(code), pick(code, values));

/** Whether the condition's code holds for the values, or why it couldn't run. */
const condition = async (
  code: string,
  values: Record<string, unknown>
): Promise<{ value: boolean } | { error: string }> => {
  const response = await evaluate(code, values);

  return 'error' in response ? response : { value: !!response.value };
};

export const scripts = {
  resolve,
  rehash,
  rewrite,
  serialize,
  pick,
  evaluate,
  condition
};
