import '@xterm/xterm/css/xterm.css';

import { useComputedColorScheme } from '@mantine/core';
import { FitAddon } from '@xterm/addon-fit';
import { type ITheme, Terminal as Xterm } from '@xterm/xterm';
import {
  FunctionComponent,
  useContext,
  useEffect,
  useEffectEvent,
  useRef,
  useState
} from 'react';

import { analytics } from '@/renderer/analytics';
import { agentNames } from '@/renderer/components/brand/agent';
import { SessionsContext } from '@/renderer/context/sessions';
import { WorkspacesContext } from '@/renderer/context/workspaces';
import type { Agent, Terminal } from '@/preload';

declare global {
  interface Window {
    terminal?: Terminal;
  }
}

const theme = (element: HTMLElement): ITheme => {
  const style = getComputedStyle(element);
  const color = (name: string) => style.getPropertyValue(name).trim();

  return {
    background: color('--mantine-color-body'),
    foreground: color('--mantine-color-text'),
    cursor: color('--mantine-color-text'),
    selectionBackground: color('--mantine-primary-color-light')
  };
};

type Props = {
  id: string;
  agent: Agent;
  workspace: string;
  hidden: boolean;
  autoFocus: boolean;
  onRename: (title: string) => void;
};

/** The user's shell opened on an agent, which reaches the workspace through its MCP server. */
const Session: FunctionComponent<Props> = ({
  id,
  agent,
  workspace,
  hidden,
  autoFocus,
  onRename
}) => {
  const scheme = useComputedColorScheme('light');
  const rename = useEffectEvent(onRename);
  const focus = useEffectEvent(() => autoFocus && xterm.current?.focus());

  const ref = useRef<HTMLDivElement>(null);
  const xterm = useRef<Xterm>(null);

  useEffect(() => {
    const terminal = window.terminal;
    const element = ref.current;

    if (!terminal || !element) return;

    const entity = new Xterm({
      fontFamily: getComputedStyle(element).getPropertyValue(
        '--mantine-font-family-monospace'
      ),
      fontSize: 12,
      theme: theme(element)
    });
    const fit = new FitAddon();
    const observer = new ResizeObserver(() => fit.fit());
    let exited = false;

    const start = () => {
      exited = false;
      terminal.start(id, {
        agent,
        workspace,
        cols: entity.cols,
        rows: entity.rows
      });
      analytics.capture('agent_opened', { agent });
    };

    const subscriptions = [
      terminal.onData(id, (data) => entity.write(data)),
      terminal.onExit(id, () => {
        exited = true;
        entity.write(
          `\r\n[Press any key to open ${agentNames[agent]} again]\r\n`
        );
      })
    ];

    entity.loadAddon(fit);
    entity.open(element);
    fit.fit();
    observer.observe(element);
    entity.onData((data) => (exited ? start() : terminal.write(id, data)));
    entity.onResize(({ cols, rows }) => terminal.resize(id, cols, rows));
    // An agent marks its state at the start of its title, where the tab
    // shows its logo.
    entity.onTitleChange((title) =>
      rename(title.replace(/^[^\p{L}\p{N}\s]+\s+/u, ''))
    );
    entity.attachCustomKeyEventHandler((event) => {
      // Ctrl+Tab cycles the panel's tabs rather than reaching the shell.
      if (event.key === 'Tab' && event.ctrlKey) return false;
      if (event.key !== 'Enter' || !event.shiftKey) return true;
      if (event.type === 'keydown') terminal.write(id, '\x1b\r');
      return false;
    });
    xterm.current = entity;

    start();

    return () => {
      subscriptions.forEach((unsubscribe) => unsubscribe());
      observer.disconnect();
      entity.dispose();
      terminal.stop(id);
    };
  }, [id, agent, workspace]);

  useEffect(() => {
    if (!hidden) focus();
  }, [hidden]);

  useEffect(() => {
    if (xterm.current && ref.current)
      xterm.current.options.theme = theme(ref.current);
  }, [scheme]);

  return (
    <div className='min-h-0 flex-1 p-2' hidden={hidden}>
      <div ref={ref} className='h-full' />
    </div>
  );
};

type AgentsProps = {
  autoFocus: boolean;
};

/** The sessions' terminals, one shown at a time, each running from when its tab is first opened. The one shown takes focus while the panel is in use. */
const Agents: FunctionComponent<AgentsProps> = ({ autoFocus }) => {
  const workspaces = useContext(WorkspacesContext);

  const sessions = useContext(SessionsContext);

  const [ids, setIds] = useState([sessions.active]);

  if (!ids.includes(sessions.active)) setIds([...ids, sessions.active]);

  return sessions.items
    .filter((item) => ids.includes(item.id))
    .map((item) => (
      <Session
        key={item.id}
        id={item.id}
        agent={item.agent}
        workspace={workspaces.id}
        hidden={item.id !== sessions.active}
        autoFocus={autoFocus}
        onRename={(title) => {
          if (title !== item.title) sessions.rename(item.id, title);
        }}
      />
    ));
};

export default Agents;
