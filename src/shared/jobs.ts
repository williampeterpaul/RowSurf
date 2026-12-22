import type { Status } from '@/shared/entities/job';

export const statuses = {
  all: [
    'queued',
    'processing',
    'success',
    'error',
    'cancelled'
  ] as const satisfies readonly Status[],
  open: ['queued', 'processing'] as Status[],
  complete: [
    'success',
    'error',
    'cancelled'
  ] as const satisfies readonly Status[]
};

export const group = {
  fields: (table: string): string => `fields-${table}`
};
