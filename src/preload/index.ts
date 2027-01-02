import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';

export type Agent = 'claude' | 'codex' | 'agy' | 'opencode';
export type TerminalOptions = {
  agent: Agent;
  workspace: string;
  cols: number;
  rows: number;
};
/** The version that's running, and where the updater is with the next. */
export type Update = {
  version: string;
  status: 'idle' | 'checking' | 'current' | 'downloading' | 'ready' | 'failed';
  error: string;
};

const listen =
  <T>(channel: string) =>
  (id: string, listener: (value: T) => void) => {
    const handler = (_: IpcRendererEvent, value: T) => listener(value);

    ipcRenderer.on(`${channel}:${id}`, handler);

    return () => {
      ipcRenderer.off(`${channel}:${id}`, handler);
    };
  };

const terminal = {
  start: (id: string, options: TerminalOptions) =>
    ipcRenderer.send('terminal:start', id, options),
  write: (id: string, data: string) =>
    ipcRenderer.send('terminal:write', id, data),
  resize: (id: string, cols: number, rows: number) =>
    ipcRenderer.send('terminal:resize', id, cols, rows),
  stop: (id: string) => ipcRenderer.send('terminal:stop', id),
  onData: listen<string>('terminal:data'),
  onExit: listen<number>('terminal:exit')
};

/** The application menu's commands, by name. */
const menu = { on: listen<void>('menu') };

const update = {
  get: (): Promise<Update> => ipcRenderer.invoke('update:get'),
  check: () => ipcRenderer.send('update:check'),
  install: () => ipcRenderer.send('update:install'),
  on: listen<Update>('update')
};

/** The app's log, shown in its folder. */
const log = { show: () => ipcRenderer.send('log:show') };

/** What the app is used for, sent from main as the pages' policy lets them reach nothing outside. */
const analytics = {
  capture: (id: string, event: string, properties: object) =>
    ipcRenderer.send('analytics:capture', id, event, properties)
};

// The core's socket and the token to open it with, asked for as the page starts so they're there by the page's first call.
const socket: Promise<{ url: string; token: string }> =
  ipcRenderer.invoke('port');

const port = { connect: () => socket };

export type Terminal = typeof terminal;
export type Menu = typeof menu;
export type Updater = typeof update;
export type Log = typeof log;
export type Analytics = typeof analytics;
export type Port = typeof port;

contextBridge.exposeInMainWorld('terminal', terminal);
contextBridge.exposeInMainWorld('menu', menu);
contextBridge.exposeInMainWorld('update', update);
contextBridge.exposeInMainWorld('log', log);
contextBridge.exposeInMainWorld('analytics', analytics);
contextBridge.exposeInMainWorld('port', port);
