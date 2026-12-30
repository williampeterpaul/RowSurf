import { TRPCError } from '@trpc/server';

import type { Database } from '@/core/database';
import type Field from '@/shared/entities/field';
import { retryDelay } from '@/core/engine/errors';
import { log } from '@/shared/log';

import { actions } from './actions';
import { completion } from './completion';
import { decision } from './decision';
import { enrichments } from './enrichments';
import { formula } from './formula';
import { research } from './research';
import type { Column, Outcome, Runner } from './types';

export type { Outcome } from './types';

export const runners: Partial<Record<Field['type'], Runner>> = {
  research,
  decision,
  completion,
  formula,
  ...enrichments,
  ...actions
};

export const execute = async (
  field: Column,
  payloads: string[],
  db: Database
): Promise<Outcome[]> => {
  const runner = runners[field.type]!;

  try {
    const outcomes: Outcome[] = [];

    for (const payload of payloads)
      outcomes.push(await runner.execute(field, payload, db));

    return outcomes;
  } catch (error) {
    if (retryDelay(error) !== undefined) throw error;

    if (error instanceof TRPCError)
      return payloads.map(() => ({ error: error.message }));

    log.error('runner failed', error, { field: field.id, type: field.type });

    return payloads.map(() => ({ error: 'Something went wrong' }));
  }
};
