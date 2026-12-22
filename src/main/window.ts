import { createHash } from 'crypto';
import path from 'path';
import { pathToFileURL } from 'url';
import {
  app,
  BrowserWindow,
  dialog,
  net,
  protocol,
  shell,
  type MessageBoxOptions
} from 'electron';

import type { TerminalOptions } from '@/preload';
import { script } from '@/shared/scheme';

import { analytics } from './analytics';
import { core } from './core';
import { log } from './log';
import { terminals } from './terminals';
import { updates } from './updates';

/** Where the window's pages come from: the bundle the app serves itself, or in dev, Vite's dev server. */
const origin =
  import.meta.env.DEV && process.env.ELECTRON_RENDERER_URL
    ? new URL(process.env.ELECTRON_RENDERER_URL).origin
    : 'app://rowsurf';

/** The pages load their own files and nothing else but the core's socket, whose address `serve` adds, and run no inline script but the one that sets the scheme. */
const policy = [
  "default-src 'self'",
  `script-src 'self' 'sha256-${createHash('sha256')
    .update(script)
    .digest('base64')}'`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'"
].join('; ');

/** The only permissions the pages get, as the grid copies and pastes through the clipboard. */
const permissions = new Set<string>([
  'clipboard-read',
  'clipboard-sanitized-write'
]);

/** Serves the bundle's files, and the page for any path that names none, under the pages' policy. */
const serve = () =>
  protocol.handle('app', async (request) => {
    const { pathname } = new URL(request.url);
    const response = await net.fetch(
      pathToFileURL(
        path.join(
          __dirname,
          '..',
          'renderer',
          path.extname(pathname) ? pathname : 'index.html'
        )
      ).href
    );
    const headers = new Headers(response.headers);

    headers.set(
      'content-security-policy',
      `${policy}; connect-src 'self' ${core.socket.url}`
    );

    return new Response(response.body, { status: response.status, headers });
  });

/** Opens the app's window. One already open, for an alert before the core started, loads again. */
const open = () => {
  const entities = BrowserWindow.getAllWindows();

  if (entities.length) return entities[0].reload();

  const entity = new BrowserWindow({
    // Its size and place are kept under its name.
    name: 'main',
    windowStatePersistence: true,
    width: 1440,
    height: 900,
    minWidth: 960,
    minHeight: 600,
    show: false,
    titleBarStyle: 'hidden',
    // Windows and Linux draw their controls over the header, in a gray that shows on either scheme.
    titleBarOverlay: { height: 40, color: '#00000000', symbolColor: '#828282' },
    trafficLightPosition: { x: 16, y: 16 },
    webPreferences: {
      contextIsolation: true,
      sandbox: true,
      preload: path.join(__dirname, '..', 'preload', 'index.js')
    }
  });

  entity.once('ready-to-show', () => entity.show());

  // The window's own background, white unless set, shows wherever a drag gets ahead of the page's repaint.
  entity.webContents.on('did-change-theme-color', (_, color) => {
    if (color) entity.setBackgroundColor(color);
  });

  entity.webContents.session.setPermissionRequestHandler(
    (_, permission, callback) => callback(permissions.has(permission))
  );
  entity.webContents.session.setPermissionCheckHandler((_, permission) =>
    permissions.has(permission)
  );

  entity.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });

  entity.webContents.on('will-navigate', (event, url) => {
    const location = new URL(url);

    if (`${location.protocol}//${location.host}` === origin) return;
    event.preventDefault();
    if (/^https?:\/\//.test(url)) shell.openExternal(url);
  });

  entity.webContents.ipc.on(
    'terminal:start',
    (_, id: string, options: TerminalOptions) =>
      terminals.start(entity.webContents, id, options)
  );
  entity.webContents.ipc.on('terminal:write', (_, id: string, data: string) =>
    terminals.write(id, data)
  );
  entity.webContents.ipc.on(
    'terminal:resize',
    (_, id: string, cols: number, rows: number) =>
      terminals.resize(id, cols, rows)
  );
  entity.webContents.ipc.on('terminal:stop', (_, id: string) =>
    terminals.stop(id)
  );
  entity.webContents.ipc.handle('update:get', () => updates.state);
  entity.webContents.ipc.on('update:check', updates.check);
  entity.webContents.ipc.on('update:install', updates.install);
  // Each page the window loads asks for the core's socket and the token to open it with.
  entity.webContents.ipc.handle('port', () => core.socket);
  entity.webContents.ipc.on('log:show', log.show);
  entity.webContents.ipc.on(
    'analytics:capture',
    (_, id: string, event: string, properties: object) =>
      analytics.capture(id, event, properties)
  );
  entity.webContents.on('did-navigate', terminals.clear);
  entity.on('closed', terminals.clear);

  // Behind an alert, since a page that crashes as it loads would otherwise reload forever.
  entity.webContents.on('render-process-gone', async (_, { reason }) => {
    log.error(`The page stopped: ${reason}`);

    const { response } = await alert({
      type: 'error',
      message: 'This page stopped working',
      detail:
        'Reload it to carry on. Your tables are safe, and columns keep running.',
      buttons: ['Reload', 'Quit']
    });

    if (response === 0) entity.reload();
    else app.quit();
  });

  entity.loadURL(`${origin}/`);
};

const focus = () => {
  const [entity] = BrowserWindow.getAllWindows();

  if (!entity) return open();
  if (entity.isMinimized()) entity.restore();

  entity.focus();
};

/** Shows an alert over the window. Without a window, macOS would block the updater's requests until it closed. */
const alert = (options: MessageBoxOptions) => {
  focus();

  const [entity] = BrowserWindow.getAllWindows();

  entity.show();

  return dialog.showMessageBox(entity, options);
};

/** Brings the window forward and passes it a menu's command; one just opened has no page to take it yet. */
const send = (channel: string) => {
  focus();
  BrowserWindow.getAllWindows()[0].webContents.send(channel);
};

export const window = { origin, serve, open, focus, alert, send };
