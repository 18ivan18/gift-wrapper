// Starts the service worker (src/sw.js), and moves a page that stays open for days on to a new version.
import { BASE } from './app';

/** After this long in the background nobody is in the middle of folding. */
const LONG_AWAY = 60 * 60 * 1000;

export async function workOffline(): Promise<void> {
  const { serviceWorker } = navigator;
  if (!serviceWorker) return; // there is none on a page without https

  // The first worker to take over has the files of this page. Any later one has those of a newer version.
  let had = serviceWorker.controller !== null;
  let outdated = false;
  serviceWorker.addEventListener('controllerchange', () => {
    outdated = had;
    had = true;
  });

  // Without a worker the page works as before, only not offline.
  const registration = await serviceWorker.register(`${BASE}sw.js`, { scope: BASE }).catch(() => null);
  if (!registration) return;

  // Browsers look for a new version when the page is opened. An app on a phone may stay open for weeks.
  let left = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) left = Date.now();
    else if (outdated && Date.now() - left > LONG_AWAY) location.reload(); // the gifts are in the address
    else registration.update().catch(() => {}); // offline
  });
}
