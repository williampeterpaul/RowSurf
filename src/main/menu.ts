import { app, Menu, type MenuItemConstructorOptions } from 'electron';

import { updates } from './updates';
import { window } from './window';

const separator = { type: 'separator' } as const;

const template: MenuItemConstructorOptions[] = [
  {
    role: 'appMenu',
    submenu: [
      { role: 'about' },
      {
        label: 'Check for Updates…',
        click: () => {
          updates.check();
          window.send('menu:updates');
        }
      },
      separator,
      {
        label: 'Settings…',
        accelerator: 'CmdOrCtrl+,',
        click: () => window.send('menu:settings')
      },
      separator,
      { role: 'services' },
      separator,
      { role: 'hide' },
      { role: 'hideOthers' },
      { role: 'unhide' },
      separator,
      { role: 'quit' }
    ]
  },
  {
    role: 'fileMenu',
    submenu: [
      {
        label: 'New Table',
        accelerator: 'CmdOrCtrl+N',
        click: () => window.send('menu:table')
      },
      separator,
      { role: 'close', accelerator: 'Shift+CmdOrCtrl+W' }
    ]
  },
  { role: 'editMenu' },
  // The default reloads the page and opens the developer tools, which are only for development.
  app.isPackaged
    ? {
        role: 'viewMenu',
        submenu: [
          { role: 'resetZoom' },
          { role: 'zoomIn' },
          { role: 'zoomOut' },
          separator,
          { role: 'togglefullscreen' }
        ]
      }
    : { role: 'viewMenu' },
  { role: 'windowMenu' }
];

const install = () => Menu.setApplicationMenu(Menu.buildFromTemplate(template));

export const menu = { install };
