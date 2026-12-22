import { Menu, Text } from '@mantine/core';
import { IconPlus } from '@tabler/icons-react';
import { FunctionComponent, useContext } from 'react';

import { AgentLogo, agentNames } from '@/renderer/components/brand/agent';
import IconButton from '@/renderer/components/icon-button';
import { TabBar } from '@/renderer/components/tab-bar';
import { SessionsContext } from '@/renderer/context/sessions';
import type { Agent } from '@/preload';

type Props = {
  hotkeys: boolean;
};

/** A tab for each agent session in the side panel, and a menu to open another. */
const Sessions: FunctionComponent<Props> = ({ hotkeys }) => {
  const sessions = useContext(SessionsContext);

  return (
    <TabBar
      items={sessions.items}
      active={sessions.active}
      hotkeys={hotkeys}
      action={
        <Menu position='bottom-start'>
          <Menu.Target>
            <IconButton label='New session'>
              <IconPlus size={16} />
            </IconButton>
          </Menu.Target>
          <Menu.Dropdown>
            {(Object.keys(agentNames) as Agent[]).map((agent) => (
              <Menu.Item
                key={agent}
                leftSection={<AgentLogo agent={agent} size={14} />}
                onClick={() => sessions.open(agent)}
              >
                {agentNames[agent]}
              </Menu.Item>
            ))}
          </Menu.Dropdown>
        </Menu>
      }
      onSelect={sessions.select}
      onClose={sessions.close}
      onMove={sessions.move}
    >
      {(session) => (
        <>
          <span className='flex w-5.5 shrink-0 justify-center'>
            <AgentLogo agent={session.agent} size={14} />
          </span>
          <Text size='sm' truncate className='flex-1'>
            {session.title || agentNames[session.agent]}
          </Text>
        </>
      )}
    </TabBar>
  );
};

export default Sessions;
