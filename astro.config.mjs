import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import offline from './offline.mjs';

// Builds get their own Vite cache, so a build never overwrites the dev server's pre-bundled React.
const building = process.argv.includes('build');

export default defineConfig({
  // GitHub Pages serves the project from a folder; dev uses the same path.
  site: 'https://18ivan18.github.io',
  base: '/gift-wrapper',
  integrations: [react(), offline()],
  // A preview keeps its files in the browser, like the real site. On the port of the dev server it would hide what is being worked on.
  server: ({ command }) => ({ port: command === 'preview' ? 4400 : 4321 }),
  vite: { cacheDir: building ? 'node_modules/.vite-build' : 'node_modules/.vite' },
});
