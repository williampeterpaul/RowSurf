import type { State } from '@/shared/entities/cell';

export const states: Record<'run' | 'end' | 'value', State[]> = {
  run: ['queued', 'reserved', 'running'],
  end: ['done', 'skipped'],
  value: ['done', 'stale']
};
