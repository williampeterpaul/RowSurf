import { FunctionComponent, useContext, useEffect, useState } from 'react';
import {
  Anchor,
  CloseButton,
  Group,
  Menu,
  Paper,
  Popover,
  ScrollArea,
  Stack,
  Text,
  TextInput,
  UnstyledButton
} from '@mantine/core';
import type { Rectangle } from '@glideapps/glide-data-grid';
import { IconChevronRight, IconSearch, IconTable } from '@tabler/icons-react';
import { useMutation } from '@tanstack/react-query';
import clsx from 'clsx';
import { useLocation } from 'wouter';

import type { Metadata, Scalar, Value } from '@/shared/entities/cell';
import type Field from '@/shared/entities/field';
import type Item from '@/shared/entities/item';
import { properties, type Property } from '@/shared/fields/controls';
import Area from '@/renderer/components/area';
import CopyButton from '@/renderer/components/copy-button';
import ToolbarButton from '@/renderer/components/toolbar-button';
import { FieldsContext } from '@/renderer/context/fields';
import { RowsContext } from '@/renderer/context/rows';
import { WorkspacesContext } from '@/renderer/context/workspaces';
import { queryClient, trpc } from '@/renderer/trpc';
import { prompt } from '@/shared/fields/prompt';
import { partition } from '@/shared/util';

import { PropertyEntry } from './entry';

/** A cell's properties, opened from it where it is in the window: searched, copied, added as columns of their own, or opened as a table with every other row's. */
export const Properties: FunctionComponent<{
  field: Field;
  value: Value;
  item: Item['id'];
  bounds: Rectangle;
  onClose: () => void;
}> = ({ field, value, item, bounds, onClose }) => {
  const workspaces = useContext(WorkspacesContext);
  const fields = useContext(FieldsContext);
  const rows = useContext(RowsContext);
  const [, navigate] = useLocation();

  const createField = useMutation(trpc.field.create.mutationOptions());
  const removeField = useMutation(trpc.field.remove.mutationOptions());
  const extractTable = useMutation(
    trpc.table.extract.mutationOptions({
      onSuccess: async ({ id }) => {
        await queryClient.invalidateQueries(trpc.table.pathFilter());
        navigate(`/tables/${id}`);
      }
    })
  );

  const [search, setSearch] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [metadata, setMetadata] = useState<Metadata | null>(null);

  const result = (value ?? {}) as Record<string, Scalar>;
  const query = search.trim().toLowerCase();
  const [propertiesPresent, propertiesEmpty] = partition(
    properties(field, value).filter(({ id, name }) =>
      `${name} ${prompt.format(result[id])}`.toLowerCase().includes(query)
    ),
    ({ id }) => prompt.format(result[id]) !== ''
  );
  const steps = (metadata?.steps ?? []).filter(({ error }) => !error);

  // Its reasoning and steps are read as it opens, as rows leave them out.
  useEffect(() => {
    rows.metadata(item, field.id).then(setMetadata);
  }, []);

  const add = (property: Property) =>
    createField.mutate({
      workspace: workspaces.id,
      table: fields.table.id,
      name: property.name,
      type: 'property',
      control: property.control,
      metadata: { field: field.id, property: property.id }
    });

  const remove = (column: Field) =>
    removeField.mutate({ workspace: workspaces.id, id: column.id });

  const entry = (property: Property) => {
    const match = fields.list.find(
      (column) =>
        column.type === 'property' &&
        column.metadata.field === field.id &&
        column.metadata.property === property.id
    );

    return (
      <PropertyEntry
        key={property.id}
        property={property}
        value={result[property.id] ?? null}
        added={!!match}
        expanded={expandedId === property.id}
        onExpand={() =>
          setExpandedId(expandedId === property.id ? null : property.id)
        }
        onAdd={() => add(property)}
        onRemove={match ? () => remove(match) : undefined}
      />
    );
  };

  return (
    <Popover
      position='bottom-start'
      width={360}
      trapFocus
      opened
      onChange={(opened) => !opened && onClose()}
    >
      <Popover.Target>
        <Area bounds={bounds} />
      </Popover.Target>
      <Popover.Dropdown p={4}>
        <TextInput
          classNames={{ input: Menu.classes.search }}
          placeholder='Search'
          leftSection={<IconSearch size={14} />}
          rightSection={
            search && <CloseButton size='sm' onClick={() => setSearch('')} />
          }
          data-autofocus
          value={search}
          onChange={(e) => setSearch(e.currentTarget.value)}
          aria-label={`Search ${field.name}`}
        />
        <ScrollArea.Autosize
          mah={420}
          type='auto'
          scrollbars='y'
          offsetScrollbars='present'
          styles={{ content: { minWidth: 0 } }}
        >
          <Stack gap={0}>
            {propertiesPresent.map(entry)}
            {propertiesEmpty.length > 0 && !query && (
              <UnstyledButton
                px='xs'
                py={4}
                aria-expanded={open}
                onClick={() => setOpen(!open)}
              >
                <Group gap={6} wrap='nowrap'>
                  <IconChevronRight
                    size={14}
                    className={clsx('text-dimmed', open && 'rotate-90')}
                  />
                  <Text size='xs' c='dimmed'>
                    {propertiesEmpty.length} empty
                  </Text>
                </Group>
              </UnstyledButton>
            )}
            {(open || query) && propertiesEmpty.map(entry)}
            {query && !propertiesPresent.length && !propertiesEmpty.length && (
              <Text size='sm' c='dimmed' px='xs' py={4}>
                Nothing matches
              </Text>
            )}
          </Stack>
          {(metadata?.reasoning || steps.length > 0) && (
            <Stack gap={4} pt={4}>
              {metadata?.reasoning && (
                <Paper withBorder p='xs' className='bg-surface'>
                  <Group justify='space-between' wrap='nowrap' mb={2}>
                    <Text size='xs' fw={500}>
                      Reasoning
                    </Text>
                    <CopyButton label='reasoning' value={metadata.reasoning} />
                  </Group>
                  <Text
                    size='sm'
                    className='wrap-break-word whitespace-pre-wrap select-text'
                  >
                    {metadata.reasoning}
                  </Text>
                </Paper>
              )}
              {steps.length > 0 && (
                <Paper withBorder p='xs' className='bg-surface'>
                  <Text size='xs' fw={500} mb={6}>
                    Steps
                  </Text>
                  <Stack gap={4}>
                    {steps.map((step, i) => {
                      const { query: stepQuery, url } = step.input as {
                        query?: string;
                        url?: string;
                      };

                      return (
                        <Group key={i} gap={8} wrap='nowrap' align='baseline'>
                          <Text size='xs' c='dimmed' w={12} ta='right'>
                            {i + 1}
                          </Text>
                          {url ? (
                            <Anchor
                              href={url}
                              target='_blank'
                              size='sm'
                              miw={0}
                              truncate
                            >
                              Read {url.replace(/^https?:\/\/(www\.)?/, '')}
                            </Anchor>
                          ) : (
                            <Text size='sm' miw={0} className='wrap-break-word'>
                              {stepQuery
                                ? `Searched the web for “${stepQuery}”`
                                : step.tool}
                            </Text>
                          )}
                        </Group>
                      );
                    })}
                  </Stack>
                </Paper>
              )}
            </Stack>
          )}
        </ScrollArea.Autosize>
        <ToolbarButton
          fullWidth
          justify='flex-start'
          mt={4}
          px='xs'
          leftSection={<IconTable size={14} />}
          loading={extractTable.isPending}
          onClick={() =>
            extractTable.mutate({ workspace: workspaces.id, id: field.id })
          }
        >
          Open as table
        </ToolbarButton>
      </Popover.Dropdown>
    </Popover>
  );
};
