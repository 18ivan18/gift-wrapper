// What it takes to open the page like an app, from an icon on the home screen.

/** The folder the site is served from, such as "/gift-wrapper/". */
export const BASE = import.meta.env.BASE_URL.replace(/\/?$/, '/');

/** The icon opens the page with this query (manifest.webmanifest.ts). No link to a gift looks like it, not even the empty one to the first box. */
export const FROM_ICON = '?app';

/** Browsers share this storage between all sites on github.io, so the name has to say whose it is. */
const LAST = 'gift-wrapper:last';

/** Remembers the link to the gifts for the next time the icon is tapped. */
export function keepLast(query: string): void {
  try {
    localStorage.setItem(LAST, query);
  } catch {
    // Storage is full or turned off. The gifts are still in the address.
  }
}

function readLast(): string | null {
  try {
    return localStorage.getItem(LAST);
  } catch {
    return null;
  }
}

/** The query to start from: the last gifts when the page was opened from its icon, and otherwise always what the link says. */
export const startQuery = (query: string, last = readLast): string => (query === FROM_ICON ? (last() ?? '') : query);
