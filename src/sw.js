// The service worker: keeps every file of the app on the device, so that it opens without a network.
// The build puts a line in front of this (offline.mjs): FILES, with the path and the hash of every file, and VERSION, the hash of them all.
//
// The page always comes from the device, all files from the same build. Opening it also makes the browser look for a new sw.js.
// The new one fetches all its files first and then takes over, so the next time the page is opened it is the new version.

const PAGE = self.registration.scope;
/** Other sites on github.io share our storage. */
const OURS = 'gift-wrapper:';
const CACHE = OURS + VERSION;

const ourCaches = async () => (await caches.keys()).filter((name) => name.startsWith(OURS));

async function install() {
  // GitHub Pages lets browsers and its own servers keep files for ten minutes, so right after a deployment some may still be old.
  // `no-cache` asks again, and with `integrity` an old file is an error: the version before stays, and the browser tries again later.
  const files = await Promise.all(Object.entries(FILES).map(async ([path, integrity]) => {
    const url = new URL(path, PAGE).href;
    const response = await fetch(url, { cache: 'no-cache', integrity });
    if (!response.ok) throw new Error(`${url}: ${response.status}`);
    return [url, response];
  }));
  const cache = await caches.open(CACHE);
  await Promise.all(files.map(([url, response]) => cache.put(url, response)));
  await self.skipWaiting();
}

async function activate() {
  // The last version before this one is kept, as a page that is just opening may still ask for its files. They have names of their own.
  const old = (await ourCaches()).filter((name) => name !== CACHE).slice(0, -1);
  await Promise.all(old.map((name) => caches.delete(name)));
  await self.clients.claim();
}

async function find(url) {
  const names = [CACHE, ...(await ourCaches()).filter((name) => name !== CACHE)];
  for (const cacheName of names) {
    const response = await caches.match(url, { cacheName, ignoreVary: true });
    if (response) return response;
  }
}

self.addEventListener('install', (event) => event.waitUntil(install()));
self.addEventListener('activate', (event) => event.waitUntil(activate()));
self.addEventListener('fetch', (event) => {
  const { request } = event;
  // The gifts are in the query, which only the page itself reads.
  const url = request.url.replace(/[?#].*/, '');
  if (request.method !== 'GET' || !url.startsWith(PAGE)) return;
  event.respondWith(find(url === `${PAGE}index.html` ? PAGE : url).then((response) => response ?? fetch(request)));
});
