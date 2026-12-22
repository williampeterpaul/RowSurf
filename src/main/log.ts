import { appendFileSync, existsSync, renameSync, statSync } from 'fs';
import path from 'path';
import { inspect } from 'util';
import { app, shell } from 'electron';

const sizeMax = 5 * 1024 * 1024;

const file = () => path.join(app.getPath('logs'), 'rowsurf.log');

/** Writes to the terminal and the log's file, which past its maximum size is kept as `.old` and starts again. A file that can't be written, such as on a full disk, is ignored. */
const write = (text: string) => {
  console.error(text);

  try {
    if (existsSync(file()) && statSync(file()).size > sizeMax)
      renameSync(file(), `${file()}.old`);

    appendFileSync(file(), `${text}\n`);
  } catch {
    // The terminal still has it.
  }
};

const emit = (level: string) => (message: unknown) =>
  write(inspect({ level, time: new Date().toISOString(), msg: message }));

const show = () => shell.showItemInFolder(file());

/** What went wrong, in main and the core, and what the updater did, in a file to send with a report. */
export const log = {
  info: emit('info'),
  warn: emit('warn'),
  error: emit('error'),
  write,
  show
};
