import type Field from '@/shared/entities/field';
import { types, type Type } from '@/shared/fields/types';

export type Group = {
  group: NonNullable<Type['group']>;
  types: Field['type'][];
};

export type Node = Field['type'] | Group;

export const isGroup = (node: Node): node is Group => typeof node === 'object';

/** What a table can add: every type made by hand, each group where its first type falls. */
const fieldTypes = (Object.keys(types) as Field['type'][]).filter(
  (type) => !types[type].compute
);

export const catalog: Node[] = [
  ...new Set(fieldTypes.map((type) => types[type].group ?? type))
].map((key) =>
  key in types
    ? (key as Field['type'])
    : {
        group: key as Group['group'],
        types: fieldTypes.filter((type) => types[type].group === key)
      }
);
