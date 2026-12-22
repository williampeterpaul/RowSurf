import { z } from 'zod';

import type Field from '@/shared/entities/field';
import { BadRequest } from '@/core/errors';
import { definition } from '@/shared/fields/definition';
import { token } from '@/shared/fields/prompt';
import { references, types } from '@/shared/fields/types';
import { formatIssues } from '@/shared/schema';

export const verify = (
  values: Pick<Field, 'type' | 'control' | 'metadata' | 'condition'> & {
    id?: string;
  },
  columns: Pick<Field, 'id'>[]
): Pick<Field, 'metadata' | 'condition'> => {
  if (
    !types[values.type].controls.some((control) => control === values.control)
  )
    throw new BadRequest(`A ${values.type} column cannot be ${values.control}`);

  if (values.condition && !types[values.type].runnable)
    throw new BadRequest(`${types[values.type].name} cannot have a condition`);

  const result = z
    .object({
      metadata: definition.schema(values),
      condition: definition.condition
    })
    .safeParse({
      metadata: values.metadata,
      condition: values.condition
    });

  if (!result.success) throw new BadRequest(formatIssues(result.error));

  const { fields } = references.setting({
    ...values,
    metadata: result.data.metadata
  });
  const index = columns.findIndex(({ id }) => id === values.id);
  const candidates = index < 0 ? columns : columns.slice(0, index);

  for (const id of [...fields, ...references.condition(values).fields])
    if (!candidates.some((column) => column.id === id))
      throw new BadRequest(
        `${token.field(id)} must be a column to the left of this one`
      );

  return { metadata: result.data.metadata, condition: result.data.condition };
};
