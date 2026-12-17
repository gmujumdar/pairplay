import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';

// base is the repo name, because GitHub Pages serves the app at /pairplay/
export default defineConfig({
  base: '/pairplay/',
  plugins: [preact()],
});
