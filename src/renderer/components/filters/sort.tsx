import { FunctionComponent } from 'react';
import { Group, Popover, Select } from '@mantine/core';
import { IconSortAscending, IconSortDescending } from '@tabler/icons-react';

import ToolbarButton from '@/renderer/components/toolbar-button';
import { sort } from '@/shared/query/sort';
import { type Member } from '@/shared/registries/filters/members';

type Props = {
  /** Each picked ascending or descending, as `<member>-asc` or `<member>-desc`. */
  members: Pick<Member, 'member' | 'label'>[];
  value: string;
  onChange: (value: string) => void;
};

/** Listed first; the first, ascending, is shown for a value no field names. */
const sorts = Object.entries(sort.options).map(([value, label]) => ({
  value,
  label
}));

const orders = [
  { value: 'asc', label: 'Ascending' },
  { value: 'desc', label: 'Descending' }
];

const Sort: FunctionComponent<Props> = ({ members, value, onChange }) => {
  const data = [
    ...sorts,
    ...members.map(({ member, label }) => ({ value: member, label }))
  ];
  const [, member, order] = /^(.+)-(asc|desc)$/.exec(value) ?? [];
  const field = data.find((option) => option.value === member);
  const selection = field
    ? { field, order }
    : { field: sorts[0], order: 'asc' };
  const Icon =
    selection.order === 'asc' ? IconSortAscending : IconSortDescending;

  return (
    <Popover position='bottom-start' middlewares={{ shift: true, flip: true }}>
      <Popover.Target>
        <ToolbarButton leftSection={<Icon size={14} />} aria-label='Sort'>
          {selection.field.label}
        </ToolbarButton>
      </Popover.Target>
      <Popover.Dropdown>
        <Group gap='xs' wrap='nowrap'>
          <Select
            w={200}
            data={data}
            value={selection.field.value}
            onChange={(value) => onChange(`${value}-${selection.order}`)}
            searchable
            maxDropdownHeight={550}
            aria-label='Column'
          />
          <Select
            w={130}
            data={orders}
            value={selection.order}
            onChange={(order) => onChange(`${selection.field.value}-${order}`)}
            aria-label='Direction'
          />
        </Group>
      </Popover.Dropdown>
    </Popover>
  );
};

export default Sort;
