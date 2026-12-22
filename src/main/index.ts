import { access, constants } from 'fs/promises';
import path from 'path';
import { app, protocol, shell } from 'electron';

import { core } from './core';
import { log } from './log';
import { menu } from './menu';
import { secret } from './secret';
import { terminals } from './terminals';
import { updates } from './updates';
import { window } from './window';

// An unpackaged run is an app of its own, so only the installed app opens its folder and Keychain item.
if (!app.isPackaged) {
  app.setName('RowSurf Dev');
  app.setPath('userData', path.join(app.getPath('appData'), 'RowSurf Dev'));
}

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'app',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      codeCache: true
    }
  }
]);

/** Shows an error, then quits. */
const showError = async (error: unknown) => {
  log.error(error);

  const { response } = await window.alert({
    type: 'error',
    message: 'Something went wrong, and RowSurf has to quit',
    detail: `${error}\n\nA newer version may fix it.`,
    buttons: ['Get the latest version', 'Show log', 'Quit'],
    cancelId: 2
  });

  if (response === 0)
    await shell.openExternal(
      'https://github.com/williampeterpaul/RowSurf/releases/latest'
    );
  if (response === 1) log.show();

  app.quit();
};

/** Offers to continue without the saved keys, as the secret they're encrypted with can't be read, and makes a new one. */
const resetSecret = async (error: unknown) => {
  log.error(error);

  const { response } = await window.alert({
    type: 'warning',
    message: "RowSurf can't read your saved API keys",
    detail:
      "Your tables are safe. If you were asked to let RowSurf use a saved password and said no, quit and open it again. If that doesn't help, continue without the keys, and enter each one again in Settings > Integrations.",
    buttons: ['Quit', 'Continue without keys']
  });

  return response === 1 ? secret.create() : undefined;
};

/** Offers to move the app to Applications, where it can update itself. */
const moveApp = async () => {
  const { response } = await window.alert({
    message: 'Move RowSurf to your Applications folder?',
    detail: "It can't update itself from where it is now.",
    buttons: ['Move to Applications', 'Not now'],
    cancelId: 1
  });

  if (response === 0) app.moveToApplicationsFolder();
};

const start = async () => {
  const system = `${process.platform} ${process.getSystemVersion()}`;

  log.info(`RowSurf ${app.getVersion()} on ${system} ${process.arch}`);

  menu.install();
  window.serve();
  // Before the core, so a release whose core can't start can still update.
  updates.start();

  const value = await secret.get().catch(resetSecret);

  if (!value) return app.quit();

  await core.start(value, window.origin, showError);
  window.open();
  app.on('activate', window.focus);
  app.on('second-instance', window.focus);

  // The app can't be changed on its disk image, nor when opened straight from Downloads, so it couldn't update itself.
  if (process.platform === 'darwin' && !app.isInApplicationsFolder())
    access(app.getPath('exe'), constants.W_OK).catch(moveApp).catch(log.error);
};

if (!app.requestSingleInstanceLock()) app.quit();
else {
  // Only macOS keeps an app without a window in reach, in its Dock.
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
  app.on('will-quit', (event) => {
    // Windows ends a stopped terminal a moment later, and node-pty crashes an app that quits before it does, so each that ends tries again.
    if (process.platform === 'win32' && terminals.processes.size) {
      event.preventDefault();
      terminals.processes.forEach((entity) => entity.onExit(() => app.quit()));
    } else core.stop();
  });

  app.whenReady().then(start).catch(showError);
}
