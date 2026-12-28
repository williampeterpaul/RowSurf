import { EventEmitter } from 'events';

import type Table from '@/shared/entities/table';
import type { CellShallow } from '@/core/records/cells';

export type CellPatch = Partial<CellShallow> &
  Pick<CellShallow, 'item' | 'field' | 'state'>;

/** Each topic names the router whose queries a write changes. `cell` and `row` carry what the live subscriptions need, and `tool` the tool an agent executed and its result's type, for the window to send as usage data; the rest only tell the window what to fetch again. */
export type Topics = {
  cell: { cells: CellPatch[] };
  row: Pick<Table, 'id'>;
  table: void;
  field: void;
  view: void;
  job: void;
  context: void;
  tool: { tool: string; type: unknown };
};

export type Message = {
  [T in keyof Topics]: { topic: T; data: Topics[T] };
}[keyof Topics];

export const events = new EventEmitter().setMaxListeners(0);

export const publish = <T extends keyof Topics>(
  workspace: string,
  topic: T,
  ...[data]: Topics[T] extends void ? [] : [Topics[T]]
): void => {
  events.emit(workspace, { topic, data });
};
