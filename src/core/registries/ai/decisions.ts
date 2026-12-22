import type { Question, ResultFor } from '@typesafe-ai/sdk';

import type { Metadata, Value } from '@/shared/entities/cell';
import type Field from '@/shared/entities/field';
import { choice, noul, score } from '@/core/ai/typesafe/api';

const steps = [
  'Clearly outside',
  'Probably outside',
  'Cannot tell',
  'Probably fits',
  'Clearly fits'
] as const;

export type Decision<Q extends Question = Question> = {
  question: (field: Pick<Field, 'metadata'>) => Q;
  parse: (result: ResultFor<Q>) => { value: Value; metadata: Metadata };
};

const define = <Q extends Question>(decision: Decision<Q>): Decision =>
  decision as unknown as Decision;

export const decisions: Partial<Record<Field['control'], Decision>> = {
  boolean: define({
    question: () => noul('Answer the question asked about the row.'),
    parse: ({ noul: value }) => ({
      value: value >= 0.5,
      metadata: { confidence: Math.max(value, 1 - value) }
    })
  }),
  select: define({
    question: ({ metadata }) =>
      choice(
        'Answer the question asked about the row.',
        Object.fromEntries(
          ((metadata.options as string[]) ?? []).map((key) => [key, null])
        )
      ),
    parse: ({ choice: value, confidence }) => ({
      value,
      metadata: { confidence }
    })
  }),
  number: define({
    question: () => score('Answer the question asked about the row.', steps),
    parse: ({ score: value, confidence }) => ({
      value: (value / (steps.length - 1)) * 100,
      metadata: { confidence }
    })
  })
};
