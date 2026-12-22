import type { Database } from '@/core/database';
import type { Metadata, Value } from '@/shared/entities/cell';
import type Field from '@/shared/entities/field';
import type Item from '@/shared/entities/item';
import type { Capacity } from '@/core/rates/provider';

export type Column = Pick<
  Field,
  'id' | 'type' | 'control' | 'metadata' | 'workspaceId'
>;

export type Outcome =
  | { value?: Value; metadata?: Metadata }
  | { error: string };

export type Inputs = {
  item: Item['id'];
  row: Array<{ key: string; label: string; value: unknown }>;
  context: Record<string, string>;
};

export type Runner = {
  capacity: Capacity;
  /** The provider whose key it calls with: the one its settings pick, or else the app's key in Settings. */
  provider?: string;
  batch?: number;
  row?: boolean;
  cache?: boolean;
  /** What a cell asks, from its inputs; a TRPCError it throws fails the cell with its message, unasked. */
  render: (field: Field, inputs: Inputs) => string;
  execute: (
    field: Column,
    payload: string,
    db: Database
  ) => Promise<Outcome>;
};
