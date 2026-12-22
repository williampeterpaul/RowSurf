import type { AddressInfo } from 'net';

import { mcp } from '@/core/agent/mcp';
import { config } from '@/core/config';
import { open } from '@/core/database';
import { engine } from '@/core/engine';
import { port } from '@/core/port';
import workspaces from '@/core/services/workspaces';
import { log } from '@/shared/log';

// What nothing caught is logged rather than stopping the app, as the server before the core did.
process.on('uncaughtException', (error) => log.error('uncaught', error));
process.on('unhandledRejection', (error) => log.error('unhandled', error));

// Main posts the config. The core opens the database with migrations applied, makes the first workspace if there is none, starts the engine, and tells main its listener's port once that serves MCP and the window's socket.
process.parentPort.once('message', async ({ data }) => {
  Object.assign(config, data);

  try {
    const db = open(config.database);

    if (!workspaces.list(db).length)
      workspaces.create(db, { name: 'Workspace' });

    engine.start(db);

    const server = await mcp.listen(db, config.port);

    port.listen(db, server);
    process.parentPort.postMessage((server.address() as AddressInfo).port);
  } catch (error) {
    log.error('the core could not start', error);
    process.exit(1);
  }
});
