import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';

// base is the repo name, because GitHub Pages serves the app at /pairadise/
export default defineConfig({
  base: '/pairadise/',
  plugins: [preact()],
});
