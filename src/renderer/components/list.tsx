import { Fragment, FunctionComponent, Key, ReactNode } from 'react';
import { Box, Divider, Group, Skeleton, Text } from '@mantine/core';
import clsx from 'clsx';

type ListItem = {
  key?: Key;
  // Shown before the label, such as an image of what the row is
  leading?: ReactNode;
  label: ReactNode;
  description: ReactNode;
  // Beneath the rest, and outside what a click opens, so it can be copied
  error?: ReactNode;
  action?: ReactNode;
  // Opens what the row is
  onClick?: () => void;
};

type Props = {
  items: ListItem[];
  loading?: boolean;
  empty?: ReactNode;
};

const placeholder: ListItem = {
  leading: <Skeleton h={26} w={26} radius='md' />,
  label: <Skeleton h={12} w={180} my={4} />,
  description: <Skeleton h={10} w={120} my={5} />
};

const List: FunctionComponent<Props> = ({ items, loading, empty }) => {
  if (!loading && !items.length) return <Text c='dimmed'>{empty}</Text>;

  return (loading ? [placeholder] : items).map((item, i) => (
    <Fragment key={item.key ?? i}>
      {i > 0 && <Divider />}
      <Group
        wrap='nowrap'
        mx={-8}
        px={8}
        className={clsx('rounded-md', item.onClick && 'hover:bg-hover')}
      >
        <div className='min-w-0 flex-1'>
          <Box
            component={item.onClick ? 'button' : 'div'}
            onClick={item.onClick}
            className='flex w-full items-center gap-3 py-2.5 text-left'
          >
            {item.leading}
            <div className='min-w-0'>
              <Text fw={500} component='div' truncate>
                {item.label}
              </Text>
              <Text c='dimmed' component='div' truncate>
                {item.description}
              </Text>
            </div>
          </Box>
          {item.error && (
            <Text c='red' className='-mt-2.5 pb-2.5 pl-9.5 select-text'>
              {item.error}
            </Text>
          )}
        </div>
        {item.action}
      </Group>
    </Fragment>
  ));
};

export default List;
