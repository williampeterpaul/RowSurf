import path from 'path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [
    {
      // A worker that electron-vite builds into a file of its own is its source file here.
      name: 'paths',
      enforce: 'pre',
      async resolveId(id, importer) {
        const [file, query] = id.split('?');

        if (query === 'modulePath') {
          const target = await this.resolve(file, importer);

          if (target) return `\0path:${target.id}`;
        }
      },
      load: (id) =>
        id.startsWith('\0path:')
          ? `export default ${JSON.stringify(id.slice('\0path:'.length))}`
          : undefined
    }
  ],
  resolve: {
    alias: { '@': path.resolve(__dirname, 'src') }
  },
  test: {
    include: ['src/**/*.test.ts'],
    // The workers are TypeScript, which Node runs as ES modules only once told to strip the types.
    execArgv: [
      '--experimental-strip-types',
      '--disable-warning=ExperimentalWarning',
      '--disable-warning=MODULE_TYPELESS_PACKAGE_JSON'
    ],
    coverage: {
      provider: 'v8',
      include: ['src/core/**', 'src/shared/**'],
      exclude: ['**/*.test.ts', '**/types.ts', '**/types/**']
    }
  }
});
