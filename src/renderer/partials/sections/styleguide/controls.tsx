import { FunctionComponent, useState } from 'react';
import {
  ActionIcon,
  Button,
  Checkbox,
  Group,
  NumberInput,
  Paper,
  SegmentedControl,
  Select,
  SimpleGrid,
  Switch,
  TagsInput,
  Textarea,
  TextInput,
  Tooltip
} from '@mantine/core';
import {
  IconArrowRight,
  IconHelp,
  IconLayoutSidebar,
  IconLetterT,
  IconPlus,
  IconSearch,
  IconTrash
} from '@tabler/icons-react';

import Columns from '@/renderer/components/filters/columns';
import Sort from '@/renderer/components/filters/sort';
import IconButton from '@/renderer/components/icon-button';
import RowMenu from '@/renderer/components/row-menu';
import { Shortcut, useMod } from '@/renderer/components/shortcut';
import ToolbarButton from '@/renderer/components/toolbar-button';
import { sort as sortConfig } from '@/shared/query/sort';

import { Example, Frame, rowItems } from './shared';

const columns = [
  { value: 'website', label: 'Website' },
  { value: 'headcount', label: 'Headcount' },
  { value: 'added', label: 'Date added' }
];

export const Buttons: FunctionComponent = () => {
  const mod = useMod();

  return (
    <>
      <Frame>
        <Example label='filled · the action'>
          <Button leftSection={<IconPlus size={14} />}>New table</Button>
        </Example>
        <Example label="variant='default'">
          <Button variant='default'>Cancel</Button>
        </Example>
        <Example label="variant='subtle' color='gray'">
          <Button variant='subtle' color='gray'>
            Clear all
          </Button>
        </Example>
        <Example label="variant='default' c='red' · in a row">
          <Button variant='default' c='red'>
            Disconnect
          </Button>
        </Example>
        <Example label="color='red' · deleting">
          <Button color='red' leftSection={<IconTrash size={14} />}>
            Delete
          </Button>
        </Example>
        <Example label='Shortcut · saving'>
          <Button>
            <Shortcut keys={[mod, '↵']}>Save</Shortcut>
          </Button>
        </Example>
        <Example label='disabled'>
          <Button variant='default' disabled>
            Delete
          </Button>
        </Example>
        <Example label='loading'>
          <Button loading>Save</Button>
        </Example>
        <Example label='rightSection · steps forward'>
          <Button rightSection={<IconArrowRight size={14} />}>Continue</Button>
        </Example>
      </Frame>
      <Frame>
        <Example label='26px · bars, as IconButton'>
          <IconButton label='Toggle sidebar'>
            <IconLayoutSidebar size={16} />
          </IconButton>
        </Example>
        <Example label='IconButton · with a shortcut'>
          <IconButton label='Search' shortcut='K'>
            <IconSearch size={16} />
          </IconButton>
        </Example>
        <Example label='sm · rows, as RowMenu'>
          <RowMenu>{rowItems}</RowMenu>
        </Example>
        <Example label="variant='default' · joined to an input">
          <ActionIcon variant='default' aria-label='Property type'>
            <IconLetterT size={14} />
          </ActionIcon>
        </Example>
        <Example label='sm · deleting, never red'>
          <ActionIcon size='sm' aria-label='Delete'>
            <IconTrash size={14} />
          </ActionIcon>
        </Example>
      </Frame>
    </>
  );
};

export const Inputs: FunctionComponent = () => (
  <Paper withBorder p='md'>
    <SimpleGrid cols={{ base: 1, sm: 2 }} spacing='lg'>
      <TextInput label='Name' placeholder='My workspace' />
      <TextInput
        label='Search'
        placeholder='Search'
        leftSection={<IconSearch size={14} />}
      />
      <TextInput label='URL' defaultValue='example' error='Input a valid URL' />
      <Select
        label='Sort by'
        defaultValue='Website'
        data={[
          { group: 'Columns', items: ['Website', 'Headcount'] },
          { group: 'Row', items: ['Date added'] }
        ]}
      />
      <TagsInput
        label={
          <Tooltip
            label='Each value is matched on its own.'
            multiline
            w={260}
            withArrow
            position='top-start'
          >
            <Group component='span' gap={4} wrap='nowrap' display='inline-flex'>
              Keywords
              <IconHelp size={14} color='var(--mantine-color-dimmed)' />
            </Group>
          </Tooltip>
        }
        defaultValue={['Pricing']}
      />
      <NumberInput label='Limit' defaultValue={100} />
      <Textarea
        label='Prompt'
        placeholder='Does {{Description}} describe a software company?'
        autosize
        minRows={2}
      />
      <TextInput label='Workspace' defaultValue='01a1e916-8154-723e' disabled />
      <Group gap='lg'>
        <Checkbox label='Auto run' defaultChecked />
        <Switch label='Enabled' defaultChecked />
      </Group>
      <div>
        <SegmentedControl data={['Text', 'Number']} />
      </div>
    </SimpleGrid>
  </Paper>
);

export const Toolbar: FunctionComponent = () => {
  const [sort, setSort] = useState(sortConfig.default);
  const [hidden, setHidden] = useState<string[]>([]);

  return (
    <Paper withBorder p={6}>
      <Group gap={4}>
        <TextInput
          variant='unstyled'
          w={180}
          placeholder='Boolean search'
          leftSection={<IconSearch size={14} />}
          aria-label='Search rows'
        />
        <Sort members={[]} value={sort} onChange={setSort} />
        <Columns columns={columns} value={hidden} onChange={setHidden} />
        <ToolbarButton leftSection={<IconPlus size={14} />}>
          Add column
        </ToolbarButton>
      </Group>
    </Paper>
  );
};
