import type { Operator } from './match';

export const labels: Record<Operator, string> = {
  exact: 'is',
  not_exact: 'is not',
  contains: 'contains',
  not_contains: 'does not contain',
  starts: 'starts with',
  not_starts: 'does not start with',
  ends: 'ends with',
  not_ends: 'does not end with',
  gt: '>',
  gte: '≥',
  lt: '<',
  lte: '≤',
  empty: 'is empty',
  not_empty: 'is not empty'
};
