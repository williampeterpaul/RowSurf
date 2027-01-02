import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import path from 'path';
import { app, type WebContents } from 'electron';
import { spawn, type IPty } from 'node-pty';
import { validate } from 'uuid';

import type { Agent, TerminalOptions } from '@/preload';

import { core } from './core';
import { instructions } from './instructions';
import { shell } from './shell';

/** What each agent takes ahead of a session's id to resume it. */
const resume: Partial<Record<Agent, string>> = {
  claude: '--resume',
  codex: 'resume',
  agy: '--conversation'
};

/** The arguments that resume the tab's last session, or none for a new tab or a session without a transcript, which no agent can resume. */
const session = (agent: Agent, file: string) => {
  try {
    const entity = JSON.parse(readFileSync(file, 'utf8'));
    // Antigravity's hook runs for its subagents too, whose root is the tab's own session.
    const id = agent === 'agy' ? entity.rootConversationId : entity.session_id;

    // The ID goes into the shell's command as it is, so it has to be one.
    return resume[agent] &&
      validate(id) &&
      existsSync(entity.transcript_path ?? entity.transcriptPath)
      ? `${resume[agent]} ${id}`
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

/** Runs the user's shell with the agent open on the tab's last session, in a folder whose .mcp.json connects Claude Code to the workspace, whose .agents connects Antigravity, and whose AGENTS.md tells each of RowSurf. Codex and OpenCode take the server through their environment. */
const start = (
  sender: WebContents,
  id: string,
  { agent, workspace, cols, rows }: TerminalOptions
) => {
  const cwd = path.join(app.getPath('userData'), 'Agents');
  const file = path.join(cwd, 'sessions', workspace, `${id}.json`);
  const url = `${core.mcp.url}/${workspace}`;
  const program = shell.open(agent, session(agent, file));
  const config = JSON.stringify({
    mcpServers: {
      rowsurf: {
        type: 'http',
        url,
        headers: { Authorization: `Bearer ${core.mcp.token}` }
      }
    }
  });

  mkdirSync(path.join(cwd, '.agents'), { recursive: true });
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(path.join(cwd, '.mcp.json'), config);
  writeFileSync(path.join(cwd, '.agents', 'mcp_config.json'), config);
  writeFileSync(path.join(cwd, '.agents', 'hooks.json'), shell.hooks);
  writeFileSync(path.join(cwd, 'AGENTS.md'), instructions);
  // Claude Code reads AGENTS.md itself only since 2.1.277, and not when the user's home folder has a CLAUDE.md.
  writeFileSync(path.join(cwd, 'CLAUDE.md'), '@AGENTS.md');

  stop(id);

  const entity = spawn(program.file, program.args, {
    name: 'xterm-256color',
    cols,
    rows,
    cwd,
    env: {
      ...program.env,
      COLORTERM: 'truecolor',
      ROWSURF_MCP_URL: url,
      ROWSURF_MCP_TOKEN: core.mcp.token,
      ROWSURF_SESSION: file,
      OPENCODE_CONFIG_CONTENT: JSON.stringify({
        mcp: {
          servers: {
            rowsurf: {
              type: 'remote',
              url,
              oauth: false,
              headers: { Authorization: `Bearer ${core.mcp.token}` }
            }
          }
        }
      })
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
