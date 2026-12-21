import { defineConfig } from 'astro/config';
import react from '@astrojs/react';

// Builds get their own Vite cache, so a build never overwrites the dev server's pre-bundled React.
const building = process.argv.includes('build');

export default defineConfig({
  integrations: [react()],
  vite: { cacheDir: building ? 'node_modules/.vite-build' : 'node_modules/.vite' },
});
