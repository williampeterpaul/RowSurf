import { FunctionComponent, ReactNode, useState } from 'react';
import { Group, Kbd, Text } from '@mantine/core';
import { Spotlight, SpotlightRootProps } from '@mantine/spotlight';
import { IconSearch } from '@tabler/icons-react';

type PickerAction = {
  id: string;
  label: string;
  description?: string;
  leftSection?: ReactNode;
  onClick: () => void;
};

type PickerGroup = { label: string; actions: PickerAction[] };

type Props = Omit<
  SpotlightRootProps,
  'query' | 'onQueryChange' | 'children'
> & {
  groups: PickerGroup[];
  placeholder?: string;
  empty?: string;
  dimmedSections?: boolean;
};

const shortcuts = [
  ['↑↓', 'navigate'],
  ['↵', 'select'],
  ['esc', 'close']
];

const SpotlightPicker: FunctionComponent<Props> = ({
  groups,
  placeholder = 'Search…',
  empty = 'No results found',
  dimmedSections,
  ...props
}) => {
  const [query, setQuery] = useState('');

  const search = query.trim().toLowerCase();
  const results = groups
    .map((group) => ({
      ...group,
      actions: group.actions.filter((action) =>
        `${action.label} ${action.description ?? ''}`
          .toLowerCase()
          .includes(search)
      )
    }))
    .filter((group) => group.actions.length);

  return (
    <Spotlight.Root
      shortcut={null}
      classNames={{
        content: 'flex flex-col overflow-hidden',
        body: 'flex min-h-0 flex-col'
      }}
      {...props}
      query={query}
      onQueryChange={setQuery}
    >
      <Spotlight.Search
        size='sm'
        placeholder={placeholder}
        leftSection={<IconSearch size={16} />}
      />
      <Spotlight.ActionsList>
        {!results.length ? (
          <Spotlight.Empty>{empty}</Spotlight.Empty>
        ) : (
          results.map((group) => (
            <Spotlight.ActionsGroup key={group.label} label={group.label}>
              {group.actions.map(({ id, ...action }) => (
                <Spotlight.Action
                  key={id}
                  {...action}
                  dimmedSections={dimmedSections}
                  highlightQuery
                />
              ))}
            </Spotlight.ActionsGroup>
          ))
        )}
      </Spotlight.ActionsList>
      <Spotlight.Footer>
        <Group gap='md'>
          {shortcuts.map(([keys, label]) => (
            <Group key={label} gap={6}>
              <Kbd size='xs'>{keys}</Kbd>
              <Text size='xs' c='dimmed'>
                {label}
              </Text>
            </Group>
          ))}
        </Group>
      </Spotlight.Footer>
    </Spotlight.Root>
  );
};

export default SpotlightPicker;
