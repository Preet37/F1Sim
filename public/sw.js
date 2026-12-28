/*
 * Lets the game open with no connection, once it has been played with one.
 *
 * The page itself always comes from the network when there is one, so a new
 * version is never hidden behind an old copy. Files with a hash in their name, or
 * behind it as `?v=`, can never change and come from the cache first. Everything else is shown from
 * the cache and refreshed behind it.
 */
const CACHE = 'f1sim-1';

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./', 'manifest.webmanifest'])).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((all) => Promise.all(all.filter((k) => k.startsWith('f1sim-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

/** Keeps a good answer, and drops the last version's copy of the same file. */
async function keep(request, response, hashed) {
  if (!response.ok || response.type !== 'basic') return;
  const cache = await caches.open(CACHE);
  await cache.put(request, response);
  if (!hashed) return;
  const stem = (url) => new URL(url).pathname.replace(/-[\w-]{8}(\.\w+)$/, '$1');
  for (const old of await cache.keys()) {
    if (old.url !== request.url && stem(old.url) === stem(request.url)) await cache.delete(old);
  }
}

const isHashed = (url) => /\/assets\/[^/]+-[\w-]{8}\.\w+$/.test(new URL(url).pathname) || /^\?v=\w{8}$/.test(new URL(url).search);

// The first visit loads the game before this file is in charge of anything.
self.addEventListener('message', (e) => {
  if (!Array.isArray(e.data)) return;
  const here = e.data.filter((u) => typeof u === 'string' && u.startsWith(self.registration.scope));
  e.waitUntil(Promise.all(here.map(async (url) => {
    if (await caches.match(url, { ignoreVary: true })) return;
    try { await keep(new Request(url), await fetch(url), isHashed(url)); } catch { /* next time */ }
  })));
});

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || request.headers.has('range')) return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    e.respondWith(fetch(request).then((r) => {
      e.waitUntil(keep(new Request('./'), r.clone(), false));
      return r;
    }).catch(() => caches.match('./', { ignoreVary: true })));
    return;
  }

  const hashed = isHashed(request.url);
  e.respondWith(caches.match(request, { ignoreVary: true }).then((had) => {
    if (had && hashed) return had;
    const fresh = fetch(request).then((r) => {
      e.waitUntil(keep(request, r.clone(), hashed));
      return r;
    });
    if (!had) return fresh;
    e.waitUntil(fresh.catch(() => undefined));
    return had;
  }));
});
