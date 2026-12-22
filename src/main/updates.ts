import { app, autoUpdater, BrowserWindow } from 'electron';
import { autoUpdater as updater } from 'electron-updater';

import type { Update } from '@/preload';

import { log } from './log';

const state: Update = { version: app.getVersion(), status: 'idle', error: '' };

const setState = (status: Update['status'], error = '') => {
  state.status = status;
  state.error = error;

  BrowserWindow.getAllWindows().forEach((entity) =>
    entity.webContents.send('update:change', state)
  );
};

/** Looks for a newer release and downloads it, unless one is already waiting. An unpackaged run has no releases to look for. A failure comes as the updater's error event. */
const check = () => {
  if (state.status !== 'ready') updater.checkForUpdates();
};

/** Checks at launch and every four hours after. What it downloads installs when the app quits. */
const start = () => {
  updater.logger = log;
  updater
    .on('checking-for-update', () => setState('checking'))
    .on('update-not-available', () => setState('current'))
    .on('update-available', () => setState('downloading'))
    .on('update-downloaded', () => setState('ready'))
    // The first line says what went wrong, and a failed request's headers follow it.
    .on('error', ({ message }) => setState('failed', message.split('\n')[0]));

  // On Linux the new version opens before this one has quit, and would quit itself while the lock is held.
  autoUpdater.on('before-quit-for-update', () =>
    app.releaseSingleInstanceLock()
  );

  check();
  setInterval(check, 4 * 60 * 60 * 1000);
};

/** Quits, installs the download and opens the new version. */
const install = () => updater.quitAndInstall();

export const updates = { state, start, check, install };
