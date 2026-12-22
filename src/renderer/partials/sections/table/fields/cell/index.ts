import { GridCellKind } from '@glideapps/glide-data-grid';

import type { Scalar, State } from '@/shared/entities/cell';
import type { Row } from '@/shared/entities/row';
import type { FieldListed } from '@/core/services/fields';
import { states } from '@/shared/cells';
import { controls } from '@/shared/fields/controls';
import { prompt } from '@/shared/fields/prompt';
import { types } from '@/shared/fields/types';

import { editors } from '../editors';
import { header, hit, renderer } from './draw';
import type { Cell, CellVariant } from './types';

export type { Cell };

/** What a cell shows in place of its value while it is in one of these states. */
const labels: Partial<Record<State, string>> = {
  queued: 'Queued',
  reserved: 'Queued',
  running: 'Running',
  skipped: 'Skipped',
  error: 'Error'
};

/** Plain text, as the grid's own columns show theirs. */
const text = (value: string): Cell => ({
  kind: GridCellKind.Custom,
  data: { kind: 'cell', variant: 'text', text: value, value },
  copyData: value,
  allowOverlay: false,
  readonly: true
});

/** A row's value in a column, or where it stands: waiting for its run, failed, out of date, or never run. */
const content = (
  field: FieldListed,
  row: Pick<Row, 'cells'>,
  updatedAt?: number
): Cell => {
  const entry = row.cells.find(({ field: id }) => id === field.id);
  const value = entry?.value ?? null;
  const { compute } = types[field.type];
  // Objects and JSON are opened, the rest typed into.
  const editable =
    types[field.type].editable &&
    ['text', 'number', 'select', 'boolean'].includes(field.control);
  const { view } = editors.control(field.type, field.control);
  const label = entry && labels[entry.state];
  const make = (variant: CellVariant, text = ''): Cell => ({
    kind: GridCellKind.Custom,
    data: {
      kind: 'cell',
      variant,
      text,
      value,
      // A value out of date fades; a label saying so doesn't.
      stale: entry?.state === 'stale' && variant !== 'state',
      runnable: field.runnable && !(entry && states.run.includes(entry.state)),
      options:
        field.control === 'select'
          ? (field.metadata.options as string[] | undefined) ?? []
          : undefined
    },
    // What screen readers hear, from Glide's table: what it draws, as a run's state or a score's percent.
    copyData: text || prompt.format(value),
    // A checkbox ticks where the rest open an editor.
    allowOverlay: editable && field.control !== 'boolean',
    readonly: !editable,
    lastUpdated: updatedAt
  });

  // A column typed into that nothing computes is a checkbox whatever it holds.
  if (field.control === 'boolean' && !field.runnable && !compute)
    return make('check');

  if (label)
    return make(
      entry.state === 'error'
        ? 'error'
        : entry.state === 'running'
        ? 'running'
        : 'state',
      label
    );

  if (value == null || value === '')
    return field.runnable && entry?.state !== 'done'
      ? make('state', entry?.state === 'stale' ? 'Stale' : 'Not run')
      : make('text');

  if (view === 'score') return make('score', `${Math.floor(Number(value))}%`);
  if (view === 'outcome') return make('outcome', value ? 'Done' : 'Skipped');

  switch (field.control) {
    case 'text':
      return make(
        /^https?:\/\/\S+$/.test(String(value)) ? 'link' : 'text',
        String(value)
      );
    case 'number':
      return make('number', Number(value).toLocaleString());
    case 'boolean':
      return make('check');
    case 'select':
      return make('text', String(value));
    default:
      return make(
        view === 'properties' ? 'properties' : 'text',
        Object.values(
          (controls[field.control].display(value, field.metadata) ??
            {}) as Record<string, Scalar>
        )
          .map(prompt.format)
          .filter(Boolean)
          .join(' · ')
      );
  }
};

export const cell = { content, text, hit, renderer, header };
