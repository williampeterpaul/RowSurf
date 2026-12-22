// Dev-only, loaded ahead of the app's own main with `electron -r` by scripts/bench/run.mjs: runs the app
// out of a scratch folder, runs page.js in its window, writes the result to BENCH_OUT and quits.
/* eslint-disable @typescript-eslint/no-var-requires */
const fs = require('fs');
const path = require('path');
const { app, safeStorage, screen, session } = require('electron');

const { BENCH_DIR: dir, BENCH_OUT: out } = process.env;

// The app's own folders hold a real database and secrets, so the bench never runs in them. Main
// moves an unpackaged run to a folder of its own as it starts, so the scratch folder stays pinned.
const check = () => {
  if (dir && app.getPath('userData') === dir) return;

  console.error(
    '[bench] BENCH_DIR must name a scratch folder for the app to run in'
  );
  process.exit(1);
};

if (dir) app.setPath('userData', dir);

const setPath = app.setPath.bind(app);

app.setPath = (name, value) => {
  if (name !== 'userData') setPath(name, value);
};

check();
app.on('ready', check);

console.log(`[bench] userData is ${app.getPath('userData')}`);

// The Keychain would ask before encrypting the secrets, which go with the scratch folder anyway.
safeStorage.encryptStringAsync = async (text) => Buffer.from(text);
safeStorage.decryptStringAsync = async (buffer) => ({
  result: buffer.toString(),
  shouldReEncrypt: false
});

// Frames and timers keep their pace behind other windows.
for (const name of [
  'disable-renderer-backgrounding',
  'disable-background-timer-throttling',
  'disable-backgrounding-occluded-windows'
])
  app.commandLine.appendSwitch(name);

const source = [
  fs.readFileSync(path.join(dir, 'devalue.js'), 'utf8'),
  fs.readFileSync(path.join(__dirname, 'page.js'), 'utf8')
].join('\n');
const preload = path.join(dir, 'bench.js');

// Quitting as the app does stops the core first; exiting at once races its exit into the app's alert.
const finish = (text, code) => {
  fs.writeFileSync(out, text);
  app.once('will-quit', () => app.exit(code));
  app.quit();
};

setTimeout(() => finish('{"error":"timed out"}', 1), 15 * 60 * 1000).unref();

// A preload of the session's own puts the bench in the page's world ahead of the page's scripts,
// so it sees the store's first message.
app.on('ready', () =>
  session.defaultSession.registerPreloadScript({
    type: 'frame',
    filePath: preload
  })
);

app.on('browser-window-created', (_, window) => {
  const display =
    screen.getAllDisplays().find(({ internal }) => internal) ??
    screen.getPrimaryDisplay();
  const { x, y, width, height } = display.workArea;

  window.setBounds({
    x: Math.round(x + (width - 1440) / 2),
    y: Math.round(y + (height - 900) / 2),
    width: 1440,
    height: 900
  });

  const options = {
    created: performance.timeOrigin + performance.now(),
    frequency: screen.getDisplayMatching(window.getBounds()).displayFrequency
  };

  fs.writeFileSync(
    preload,
    `require('electron').webFrame.executeJavaScript(${JSON.stringify(
      `${source}\nbench(${JSON.stringify(options)});`
    )});`
  );

  // Shown without taking focus from whatever else is in use, and kept in front so it keeps painting.
  window.show = () => {
    window.setAlwaysOnTop(true, 'floating');
    window.showInactive();
  };

  window.webContents.on('console-message', ({ message }) => {
    if (message.startsWith('[bench:result] '))
      finish(message.slice('[bench:result] '.length), 0);
    else if (message.startsWith('[bench:error] ')) {
      console.error(message);
      finish(JSON.stringify({ error: message }), 1);
    }
  });
});
