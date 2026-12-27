// Service worker.
// - App files: pre-cached per version, cache-first. A new version waits until the page says SKIP_WAITING
//   (the user tapped Muat ulang), so nobody is reloaded in the middle of typing.
// - Covers: cache-first, because a changed cover gets a new address. Small ones (diary, lists) up to 2,000,
//   large ones (title pages, cards) up to 100.
// - Everything else (search, title data): not touched, goes to the network.
// IndexedDB is never touched here: updating the app cannot lose data.
importScripts('./sw-manifest.js');

const APP_CACHE = `sampul-app-${self.SW_VERSION}`;
const SMALL = 'sampul-covers-small';
const LARGE = 'sampul-covers-large';
const LIMITS = { [SMALL]: 2000, [LARGE]: 100 };

/** Cache for a cover address, or null when the address is not a cover. */
function coverCache(url) {
  if (url.hostname === 's4.anilist.co') return url.pathname.includes('/medium/') ? SMALL : LARGE;
  if (url.hostname === 'covers.openlibrary.org') return url.pathname.endsWith('-M.jpg') ? SMALL : LARGE;
  if (/^is\d-ssl\.mzstatic\.com$/.test(url.hostname)) return /\/300x300\w*\.\w+$/.test(url.pathname) ? SMALL : LARGE;
  return null;
}

self.addEventListener('install', event => {
  event.waitUntil(caches.open(APP_CACHE).then(c => c.addAll(self.SW_FILES.map(f => new Request(f, { cache: 'reload' })))));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    // Cinescope may live on the same origin: only our own prefix is cleaned up.
    const keep = new Set([APP_CACHE, SMALL, LARGE]);
    for (const k of await caches.keys()) if (k.startsWith('sampul-') && !keep.has(k)) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
  if (event.data === 'VERSION') event.source?.postMessage({ type: 'VERSION', version: self.SW_VERSION });
});

async function store(name, key, res) {
  const cache = await caches.open(name);
  await cache.put(key, res);
  const keys = await cache.keys();
  for (const old of keys.slice(0, Math.max(0, keys.length - LIMITS[name]))) await cache.delete(old);   // oldest first
}

/**
 * Always asks with CORS, also for a plain <img>: an opaque answer could not be drawn on a card and counts
 * far larger against the storage quota. The browser may hold a copy without CORS headers; "reload" skips it.
 */
async function fetchCover(url) {
  const opts = { mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer' };
  try { return await fetch(url, opts); } catch { return fetch(url, { ...opts, cache: 'reload' }); }
}

async function cover(event, url, name) {
  url.searchParams.delete('cors');   // added by canvas.js for its second attempt
  const hit = await (await caches.open(name)).match(url.href);
  if (hit) return hit;
  let res;
  try { res = await fetchCover(url.href); } catch (err) {
    if (event.request.mode === 'no-cors') return fetch(event.request);
    throw err;
  }
  if (res.ok) event.waitUntil(store(name, url.href, res.clone()).catch(() => {}));   // storage full: still show it
  return res;
}

async function appFile(req, key = req) {
  const hit = await (await caches.open(APP_CACHE)).match(key, { ignoreSearch: true });
  return hit || fetch(req);
}

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin) {
    // Every page of the app is the same index.html (routes live in the #hash).
    event.respondWith(req.mode === 'navigate' ? appFile(req, './') : appFile(req));
    return;
  }
  const name = coverCache(url);
  if (name) event.respondWith(cover(event, url, name));
});
