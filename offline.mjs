// Writes the service worker at the end of a build, with the list of everything that was built.
// Only a build has one: in development it would keep showing old files.
import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const hash = (data) => createHash('sha256').update(data).digest('base64');

export default function offline() {
  return {
    name: 'offline',
    hooks: {
      'astro:build:done': async ({ dir }) => {
        const root = fileURLToPath(dir);
        const entries = await readdir(root, { recursive: true, withFileTypes: true });
        const paths = entries.filter((e) => e.isFile() && !e.name.startsWith('.')).map((e) => relative(root, join(e.parentPath, e.name)).split(sep).join('/')).sort();
        const files = {};
        // The page is asked for by its folder.
        for (const path of paths) files[path === 'index.html' ? './' : path] = `sha256-${hash(await readFile(join(root, path)))}`;
        const list = JSON.stringify(files);
        const worker = await readFile(new URL('./src/sw.js', import.meta.url), 'utf8');
        await writeFile(join(root, 'sw.js'), `const FILES = ${list}, VERSION = '${hash(list).slice(0, 12)}';\n${worker}`);
      },
    },
  };
}
