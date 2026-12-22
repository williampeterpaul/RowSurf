import { typesafeApi } from '@/core/ai/typesafe/api';
import { decisions } from '@/core/registries/ai/decisions';

import { question } from './shared';
import type { Runner } from './types';

export const decision: Runner = {
  capacity: typesafeApi.capacity,
  provider: 'TypeSafe',
  ...question,
  execute: async (field, payload, db) => {
    const entry = decisions[field.control]!;
    const { result } = await typesafeApi.query(db, payload, {
      result: entry.question(field)
    });

    return entry.parse(result);
  }
};
