import { FunctionComponent } from 'react';
import { Anchor, Box, Group, Text, UnstyledButton } from '@mantine/core';
import {
  IconColumnInsertRight,
  IconLink,
  IconLinkOff
} from '@tabler/icons-react';
import clsx from 'clsx';

import type { Scalar } from '@/shared/entities/cell';
import type { Property } from '@/shared/fields/controls';
import CopyButton from '@/renderer/components/copy-button';
import Dash from '@/renderer/components/dash';
import { controls } from '@/renderer/components/fields/controls';
import IconButton from '@/renderer/components/icon-button';
import { prompt } from '@/shared/fields/prompt';

export const PropertyEntry: FunctionComponent<{
  property: Property;
  value: Scalar;
  added: boolean;
  expanded: boolean;
  onExpand: () => void;
  onAdd: () => void;
  onRemove?: () => void;
}> = ({ property, value, added, expanded, onExpand, onAdd, onRemove }) => {
  const { icon: Icon } = controls[property.control];
  const text = prompt.format(value);
  const label = typeof value === 'number' ? value.toLocaleString() : text;
  const index = property.name.slice(0, -1).lastIndexOf('.') + 1;

  return (
    <Box className='group rounded-md hover:bg-hover'>
      <Group gap={2} wrap='nowrap' pr={4}>
        <UnstyledButton
          flex={1}
          miw={0}
          px='xs'
          py={4}
          aria-expanded={expanded}
          onClick={onExpand}
        >
          <Group gap={6} wrap='nowrap'>
            <Icon size={14} className='shrink-0 text-dimmed' />
            <Group gap={0} wrap='nowrap' miw={0} maw='60%' className='shrink-0'>
              {index > 0 && (
                <Text size='sm' c='dimmed' miw={0} truncate>
                  {property.name.slice(0, index)}
                </Text>
              )}
              <Text size='sm' fw={500} className='max-w-full shrink-0' truncate>
                {property.name.slice(index)}
              </Text>
            </Group>
            {!expanded && (
              <Text size='sm' c='dimmed' miw={0} truncate>
                {label || <Dash />}
              </Text>
            )}
          </Group>
        </UnstyledButton>
        <Group
          gap={2}
          wrap='nowrap'
          className={clsx(
            !expanded &&
              'opacity-0 group-focus-within:opacity-100 group-hover:opacity-100'
          )}
        >
          <CopyButton label={property.name} value={text} />
          {!added && (
            <IconButton
              label='Add to column'
              aria-label={`Add ${property.name} to a column`}
              size='sm'
              onClick={onAdd}
            >
              <IconColumnInsertRight size={14} />
            </IconButton>
          )}
        </Group>
        {added && (
          <IconButton
            label='Remove from column'
            aria-label={`Remove ${property.name} from its column`}
            size='sm'
            className='group/remove'
            disabled={!onRemove}
            onClick={onRemove}
          >
            <IconLink
              size={14}
              className='group-hover/remove:hidden group-focus-visible/remove:hidden'
            />
            <IconLinkOff
              size={14}
              className='hidden group-hover/remove:block group-focus-visible/remove:block'
            />
          </IconButton>
        )}
      </Group>
      {expanded && (
        <Box pl={32} pr='xs' pb={6}>
          {/^https?:\/\/\S+$/.test(text) ? (
            <Anchor href={text} target='_blank' size='sm' className='break-all'>
              {text}
            </Anchor>
          ) : (
            <Text
              size='sm'
              className='wrap-break-word whitespace-pre-wrap select-text'
            >
              {label || <Dash />}
            </Text>
          )}
        </Box>
      )}
    </Box>
  );
};
