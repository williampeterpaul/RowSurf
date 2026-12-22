import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import path from 'path';
import { app, type WebContents } from 'electron';
import { spawn, type IPty } from 'node-pty';
import { validate } from 'uuid';

import type { Agent, TerminalOptions } from '@/preload';

import { core } from './core';
import { shell } from './shell';

/** What each agent takes ahead of a session's id to resume it. */
const resume = { claude: '--resume', codex: 'resume' };

/** The arguments that resume the tab's last session, or none for a new tab or a session without a transcript, which neither agent can resume. */
const session = (agent: Agent, file: string) => {
  try {
    const entity = JSON.parse(readFileSync(file, 'utf8'));

    // The ID goes into the shell's command as it is, so it has to be one.
    return validate(entity.session_id) && existsSync(entity.transcript_path)
      ? `${resume[agent]} ${entity.session_id}`
      : '';
  } catch {
    return '';
  }
};

const sessions = new Map<string, IPty>();

/** Every terminal still running, a stopped one until it ends. */
const processes = new Set<IPty>();

const stop = (id: string) => {
  const entity = sessions.get(id);

  sessions.delete(id);
  entity?.kill();
};

/** Runs the user's shell with the agent open on the tab's last session, in a folder whose .mcp.json connects Claude Code to the workspace. */
const start = (
  sender: WebContents,
  id: string,
  { agent, workspace, cols, rows }: TerminalOptions
) => {
  const cwd = path.join(app.getPath('userData'), 'Agents');
  const file = path.join(cwd, 'sessions', workspace, `${id}.json`);
  const program = shell.open(agent, session(agent, file));

  mkdirSync(path.join(cwd, '.claude'), { recursive: true });
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(
    path.join(cwd, '.mcp.json'),
    JSON.stringify({
      mcpServers: {
        rowsurf: {
          type: 'http',
          url: '${ROWSURF_MCP_URL}',
          headers: { Authorization: 'Bearer ${ROWSURF_MCP_TOKEN}' }
        }
      }
    })
  );
  writeFileSync(
    path.join(cwd, '.claude', 'settings.json'),
    JSON.stringify({ enabledMcpjsonServers: ['rowsurf'] })
  );

  stop(id);

  const entity = spawn(program.file, program.args, {
    name: 'xterm-256color',
    cols,
    rows,
    cwd,
    env: {
      ...program.env,
      COLORTERM: 'truecolor',
      ROWSURF_MCP_URL: `${core.mcp.url}/${workspace}`,
      ROWSURF_MCP_TOKEN: core.mcp.token,
      ROWSURF_SESSION: file
    },
    // Without it, node-pty stops a Windows terminal by running Electron as Node, which the app's fuses turn off.
    useConptyDll: true
  });

  sessions.set(id, entity);
  processes.add(entity);

  entity.onData((data) => {
    if (sessions.get(id) === entity && !sender.isDestroyed())
      sender.send(`terminal:data:${id}`, data);
  });
  entity.onExit(({ exitCode }) => {
    processes.delete(entity);

    if (sessions.get(id) === entity) {
      if (!sender.isDestroyed()) sender.send(`terminal:exit:${id}`, exitCode);
      sessions.delete(id);
    }
  });
};

const write = (id: string, data: string) => sessions.get(id)?.write(data);

const resize = (id: string, cols: number, rows: number) =>
  sessions.get(id)?.resize(cols, rows);

const clear = () => sessions.forEach((_, id) => stop(id));

export const terminals = { processes, start, write, resize, stop, clear };
