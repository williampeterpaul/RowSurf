import type { Value } from '@/shared/entities/cell';
import type { Script } from '@/shared/entities/field';
import { formatIssues } from '@/shared/schema';

import { controls } from '@/shared/fields/controls';
import { scripts } from '../script';
import { tokens } from './shared';
import type { Runner } from './types';

export const formula: Runner = {
  capacity: { name: 'formula', concurrent: 10, limits: [] },
  batch: 25,
  cache: false,
  render: (field, inputs) =>
    JSON.stringify(
      scripts.pick((field.metadata.script as Script).code, tokens(inputs))
    ),
  execute: async (field, payload) => {
    const response = await scripts.evaluate(
      (field.metadata.script as Script).code,
      JSON.parse(payload)
    );

    if ('error' in response)
      return { error: `Formula failed: ${response.error}` };

    const result = controls[field.control]
      .schema(field.metadata)
      .safeParse(response.value ?? null);

    return result.success
      ? { value: result.data as Value }
      : { error: `Formula failed: ${formatIssues(result.error)}` };
  }
};
