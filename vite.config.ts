import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };

// base is the repo name, because GitHub Pages serves the app at /pairplay/
export default defineConfig({
  base: '/pairplay/',
  plugins: [preact()],
  define: { __APP_VERSION__: JSON.stringify(version) },
});
