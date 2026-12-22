import type Field from '@/shared/entities/field';

import type { Member } from './members';

type Column = Pick<Field, 'id' | 'name' | 'type' | 'control' | 'metadata'>;

/** The member a table's column is filtered as. */
const path = (id: Field['id']): string => `field.${id}`;

/** The field a member names, or none for any other member. */
const id = (member: string): Field['id'] | undefined => {
  const match = /^field\.([0-9a-f-]{36})$/.exec(member);
  return match ? match[1] : undefined;
};

const isFilterable = ({ control }: Pick<Field, 'control'>): boolean =>
  control !== 'object' && control !== 'json';

/** A table's columns, as what its rows can be filtered by. */
const members = (fields: Column[]): Member[] =>
  fields.flatMap(({ id, name, control, metadata }) =>
    control === 'object' || control === 'json'
      ? []
      : {
          member: path(id),
          label: name,
          group: 'Custom',
          control: control === 'boolean' ? 'select' : control,
          ...(control === 'boolean' && {
            options: [
              { value: 'true', label: 'Yes' },
              { value: 'false', label: 'No' }
            ]
          }),
          ...(control === 'select' && {
            options: ((metadata.options as string[]) ?? []).map((value) => ({
              value,
              label: value
            }))
          })
        }
  );

export const columns = { path, id, isFilterable, members };
