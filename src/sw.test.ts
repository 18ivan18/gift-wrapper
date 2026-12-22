import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const SITE = 'https://example.com/gift-wrapper/';
const source = readFileSync('src/sw.js', 'utf8');

/** Runs the worker against a made-up browser. `network` holds the files on the server, `stored` the caches by name, oldest first. */
function start(version: string, network: Record<string, string>, stored = new Map<string, Map<string, string>>()) {
  const listeners: Record<string, (event: unknown) => void> = {};
  const open = (name: string) => stored.get(name) ?? stored.set(name, new Map()).get(name)!;
  const caches = {
    keys: async () => [...stored.keys()],
    open: async (name: string) => ({ put: async (url: string, r: { body: string }) => void open(name).set(url, r.body) }),
    match: async (url: string, { cacheName }: { cacheName: string }) => stored.get(cacheName)?.get(url),
    delete: async (name: string) => stored.delete(name),
  };
  // The hash of a file is its text here.
  const fetch = async (what: string | { url: string }, init?: { integrity: string }) => {
    const body = network[typeof what === 'string' ? what : what.url];
    if (init && body !== init.integrity) throw new TypeError('integrity');
    return init ? { ok: true, body } : body;
  };
  const self = {
    registration: { scope: SITE }, skipWaiting: async () => {}, clients: { claim: async () => {} },
    addEventListener: (name: string, f: (event: unknown) => void) => (listeners[name] = f),
  };
  const FILES = { './': `page ${version}`, [`${version}.js`]: `code ${version}` };
  new Function('self', 'caches', 'fetch', 'FILES', 'VERSION', source)(self, caches, fetch, FILES, version);
  const lasting = (name: string) => new Promise((done) => listeners[name]({ waitUntil: done }));
  return {
    stored,
    install: async () => { await lasting('install'); await lasting('activate'); },
    get: (url: string, method = 'GET') => {
      let answer: unknown = 'not ours';
      listeners.fetch({ request: { url, method }, respondWith: (r: unknown) => (answer = r) });
      return answer;
    },
  };
}
const server = (v: string) => ({ [SITE]: `page ${v}`, [`${SITE}${v}.js`]: `code ${v}` });

describe('the service worker', () => {
  it('answers with the page whatever the query is, and leaves the rest alone', async () => {
    const worker = start('v1', server('v1'));
    await worker.install();
    for (const url of ['', '?gift=box_30x20x10&gift=cylinder_8x12', '?app', 'index.html?x=40']) expect(await worker.get(SITE + url)).toBe('page v1');
    expect(await worker.get(`${SITE}v1.js`)).toBe('code v1');
    expect(worker.get('https://example.com/other/')).toBe('not ours');
    expect(worker.get(SITE, 'POST')).toBe('not ours');
  });

  it('does not take over with a file of another version', async () => {
    const worker = start('v2', { ...server('v2'), [SITE]: 'page v1' });
    await expect(worker.install()).rejects.toThrow('integrity');
    expect(worker.stored.size).toBe(0);
  });

  it('still has the files of the version before, and removes older ones, but only its own', async () => {
    const stored = new Map([['other-site', new Map()]]);
    let worker = start('v1', server('v1'), stored);
    for (const v of ['v1', 'v2', 'v3']) {
      worker = start(v, server(v), stored);
      await worker.install();
    }
    expect([...stored.keys()]).toEqual(['other-site', 'gift-wrapper:v2', 'gift-wrapper:v3']);
    expect(await worker.get(SITE)).toBe('page v3');
    expect(await worker.get(`${SITE}v2.js`)).toBe('code v2');
  });
});
