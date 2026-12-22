import { cpSync } from 'fs';
import { resolve } from 'path';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'electron-vite';

import { script } from './src/shared/scheme';

const alias = { '@': resolve(__dirname, 'src') };

/** Imports Glide's cell editor with the grid. Glide loads it with React.lazy, and React holds what loads late back for 300 ms, in which the first edit loses what's typed. */
const editor = {
  name: 'editor',
  transform: {
    filter: {
      id: /glide-data-grid[\\/]dist[\\/]esm[\\/]data-editor[\\/]data-editor\.js$/
    },
    handler: (code: string) =>
      code.replace(
        /const (\w+) = React\.lazy\(async \(\) => await import\((".+?")\)\)/,
        'import $1 from $2'
      )
  }
};

/** Writes the licenses of the packages each build bundles beside it, as they require of an app that ships them. */
const license = { fileName: 'licenses.md' };

/** Main with the core beside it as a second entry, the preload, and the window's pages. */
export default defineConfig({
  main: {
    resolve: { alias },
    plugins: [
      {
        name: 'licenses',
        // The core's workers are builds of their own, never written, whose lists would replace the core's.
        config: ({ build }) => ({
          build: { license: build?.write !== false && license }
        })
      },
      {
        name: 'migrations',
        // Beside the core, which applies them from its own folder, as its source does in tests.
        writeBundle: ({ dir }) =>
          cpSync('src/core/database/migrations', `${dir}/migrations`, {
            recursive: true
          })
      }
    ],
    build: {
      rolldownOptions: {
        input: { index: 'src/main/index.ts', core: 'src/core/index.ts' }
      }
    }
  },
  preload: { resolve: { alias } },
  renderer: {
    resolve: { alias },
    // In dev, Vite bundles Glide ahead, with plugins of its own.
    optimizeDeps: { rolldownOptions: { plugins: [editor] } },
    plugins: [
      react(),
      editor,
      {
        name: 'scheme',
        // Ahead of the stylesheets, so the saved scheme applies before the first paint.
        transformIndexHtml: () => [
          { tag: 'script', children: script, injectTo: 'head-prepend' }
        ]
      },
      {
        name: 'base',
        // electron-vite makes a production page's base relative, for pages loaded from files. The app serves its page for any path that names no file, so the assets come from the root.
        config: () => ({ base: '/' })
      }
    ],
    // Minified, as Vite builds pages, and every asset a file of its own: the pages' policy loads fonts from the app, not from data URLs.
    build: { license, minify: true, assetsInlineLimit: 0 },
    server: { host: '127.0.0.1', port: 5173, strictPort: true }
  }
});
