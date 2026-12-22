import { FunctionComponent } from 'react';
import { Menu } from '@mantine/core';
import { IconCheck, IconLayoutColumns } from '@tabler/icons-react';

import type { Option } from '@/shared/registries/filters/members';
import ToolbarButton from '@/renderer/components/toolbar-button';

type Props = {
  /** The grid's columns. */
  columns: Option[];
  /** Those of `columns` hidden, by value. */
  value: string[];
  onChange: (value: string[]) => void;
};

/** Shows and hides the grid's columns, the menu staying open to toggle several. */
const Columns: FunctionComponent<Props> = ({ columns, value, onChange }) => {
  const count = columns.filter(
    (column) => !value.includes(column.value)
  ).length;

  return (
    <Menu
      position='bottom-end'
      width={240}
      closeOnItemClick={false}
      middlewares={{ size: true }}
      classNames={{ dropdown: 'flex flex-col overflow-y-auto' }}
    >
      <Menu.Target>
        <ToolbarButton leftSection={<IconLayoutColumns size={14} />}>
          {`${count}/${columns.length} columns`}
        </ToolbarButton>
      </Menu.Target>
      <Menu.Dropdown>
        {columns.map(({ value: column, label }) => (
          <Menu.Item
            key={column}
            rightSection={!value.includes(column) && <IconCheck size={14} />}
            onClick={() =>
              onChange(
                value.includes(column)
                  ? value.filter((id) => id !== column)
                  : [...value, column]
              )
            }
          >
            {label}
          </Menu.Item>
        ))}
        {columns.length > 0 && <Menu.Divider />}
        {count < columns.length && (
          <Menu.Item onClick={() => onChange([])}>Show all</Menu.Item>
        )}
        {count > 0 && (
          <Menu.Item
            onClick={() => onChange(columns.map(({ value }) => value))}
          >
            Hide all
          </Menu.Item>
        )}
      </Menu.Dropdown>
    </Menu>
  );
};

export default Columns;
