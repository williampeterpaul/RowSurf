import { FunctionComponent, useState } from 'react';
import { Anchor, Button, Group, Paper, SegmentedControl } from '@mantine/core';
import { IconPlug } from '@tabler/icons-react';

import IconTile from '@/renderer/components/icon-tile';
import List from '@/renderer/components/list';
import NameInput from '@/renderer/components/name-input';
import RowMenu from '@/renderer/components/row-menu';

import { rowItems } from './shared';

export const Lists: FunctionComponent = () => {
  const [list, setList] = useState('rows');
  const [name, setName] = useState('RowSurf');

  return (
    <>
      <Group justify='flex-end'>
        <SegmentedControl
          value={list}
          onChange={setList}
          data={[
            { value: 'rows', label: 'Rows' },
            { value: 'loading', label: 'Loading' },
            { value: 'empty', label: 'Empty' }
          ]}
        />
      </Group>
      <Paper withBorder p='md'>
        <List
          loading={list === 'loading'}
          empty={
            <>
              No integrations yet.{' '}
              <Anchor component='button' inherit>
                Connect
              </Anchor>
            </>
          }
          items={
            list === 'rows'
              ? [
                  {
                    label: 'Name',
                    description: 'Saved as it’s left',
                    action: <NameInput w={240} value={name} onSave={setName} />
                  },
                  {
                    leading: (
                      <IconTile>
                        <IconPlug size={14} />
                      </IconTile>
                    ),
                    label: 'Production',
                    description: 'HTTP · Last used 2 hours ago',
                    error: 'The API key was refused',
                    onClick: () => undefined,
                    action: <RowMenu>{rowItems}</RowMenu>
                  },
                  {
                    label: 'Delete workspace',
                    description: "You can't delete your only workspace",
                    action: (
                      <Button variant='default' disabled>
                        Delete
                      </Button>
                    )
                  }
                ]
              : []
          }
        />
      </Paper>
    </>
  );
};
