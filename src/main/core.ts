import { randomBytes } from 'crypto';
import path from 'path';
import { app, utilityProcess, type UtilityProcess } from 'electron';

import type { Config } from '@/core/config';
import { listener } from '@/shared/listener';

import { log } from './log';

/** The window's socket on the core's listener, once it listens, and the token its pages open it with. */
const socket = { url: '', token: randomBytes(32).toString('base64url') };

/** MCP on the same listener, with a token of its own, since an agent and all it runs can read it. */
const mcp = { url: '', token: randomBytes(32).toString('base64url') };

let child: UtilityProcess | undefined;

/** Starts the core and resolves once it serves. Calls `onExit` if the core exits, then or later. Only in dev may the pages from `origin`, Vite's server, open the socket without the token. */
const start = async (
  secret: string,
  origin: string,
  onExit: (error: string) => void
): Promise<void> => {
  const options: Config = {
    database: path.join(app.getPath('userData'), 'rowsurf.sqlite'),
    port: import.meta.env.DEV ? listener.dev : 0,
    tokens: { socket: socket.token, mcp: mcp.token },
    secret,
    origin: import.meta.env.DEV ? origin : undefined
  };

  child = utilityProcess.fork(path.join(__dirname, 'core.js'), [], {
    serviceName: 'RowSurf core',
    // Warnings and errors go in the log. The rest, which can hold what a provider sent, only reaches the terminal in dev: on Windows, the installed app has no output to inherit, and Electron crashes if it tries.
    stdio: ['ignore', import.meta.env.DEV ? 'inherit' : 'ignore', 'pipe']
  });

  child.stderr?.on('data', (data) => log.write(String(data).trimEnd()));
  child.once('exit', (code) => onExit(`The core exited with code ${code}.`));
  child.postMessage(options);

  const port = await new Promise<number>((resolve) =>
    child?.once('message', resolve)
  );

  socket.url = `ws://127.0.0.1:${port}${listener.path}`;
  mcp.url = `http://127.0.0.1:${port}/api/mcp`;
};

const stop = () => {
  child?.removeAllListeners('exit');
  child?.kill();
};

export const core = { socket, mcp, start, stop };
