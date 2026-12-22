import { FunctionComponent, ReactNode } from 'react';
import {
  ActionIcon,
  Box,
  CloseButton,
  Divider,
  Group,
  ScrollArea
} from '@mantine/core';
import { IconArrowLeft } from '@tabler/icons-react';

import { useSettings } from '@/renderer/hooks/use-settings';

type Props = {
  title: ReactNode;
  action?: ReactNode;
  onBack?: () => void;
  children: ReactNode;
};

/** A page of the settings: a bar with its title and actions, above its content. */
const Pane: FunctionComponent<Props> = ({
  title,
  action,
  onBack,
  children
}) => {
  const settings = useSettings();

  return (
    <div className='flex min-w-0 flex-1 flex-col'>
      <Group h={40} pl={onBack ? 6 : 'md'} pr={6} gap={4} wrap='nowrap'>
        {onBack && (
          <ActionIcon aria-label='Back' onClick={onBack}>
            <IconArrowLeft size={16} />
          </ActionIcon>
        )}
        <Box fz='sm' fw={500} className='min-w-0 flex-1'>
          {title}
        </Box>
        {action}
        <CloseButton onClick={settings.close} aria-label='Close settings' />
      </Group>
      <Divider />
      <ScrollArea
        flex={1}
        scrollbars='y'
        classNames={{ content: 'flex min-h-full flex-col' }}
      >
        <Box p='md' className='flex flex-1 flex-col'>
          {children}
        </Box>
      </ScrollArea>
    </div>
  );
};

export default Pane;
