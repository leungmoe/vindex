// Keeps the iPhone app instant and working offline. Bump VERSION when the app files change.
// The app always opens from the copy saved on the phone (no waiting on the network). In the background it
// checks GitHub for newer files; if any changed, the open app offers a reload. Error pages are never saved.
const VERSION = 'vindex-12';
const FILES = ['./', 'index.html', 'app.css', 'app.js', 'cover.js', 'frame.js', 'sheet.js', 'entry.js', 'csv.js', 'tidy-v1.json', 'store-dropbox.js', 'manifest.webmanifest',
  'fonts/archivo.woff2', 'fonts/archivo-ext.woff2', 'fonts/fraunces.woff2', 'fonts/fraunces-italic.woff2', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];
const tell = msg => self.clients.matchAll({ includeUncontrolled: true }).then(cs => cs.forEach(c => c.postMessage(msg)));

self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => {
    const old = ks.filter(k => k !== VERSION && k !== 'vx-images');
    return Promise.all(old.map(k => caches.delete(k))).then(() => self.clients.claim()).then(() => { if (old.length) tell({ type: 'vx-updated' }); });
  }));
});

const fixed = p => /\/(fonts|icons)\//.test(p);   // never change between versions: no need to re-check
let lastCheck = 0;
const same = (a, b) => { if (a.byteLength !== b.byteLength) return false; const x = new Uint8Array(a), y = new Uint8Array(b); for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return false; return true; };
async function refresh(req, cache, old) {
  const r = await fetch(req, { cache: 'no-cache' });   // a quick "has it changed?" check with GitHub
  if (!r.ok) throw new Error('bad ' + r.status);
  if (old && same(await old.clone().arrayBuffer(), await r.clone().arrayBuffer())) return r;
  await cache.put(req, r.clone());
  if (old) { clearTimeout(refresh.t); refresh.t = setTimeout(() => tell({ type: 'vx-updated' }), 1500); }
  return r;
}
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(VERSION), nav = e.request.mode === 'navigate';
    const key = nav ? new Request(u.origin + u.pathname) : e.request;   // "?code=…" after signing in is the same page
    const hit = await cache.match(key, { ignoreSearch: true }) || (nav ? await cache.match('index.html') : null);
    if (hit) {
      // check for newer files once per launch (the page load and the files it pulls in), never fonts and icons
      if (!fixed(u.pathname) && (nav ? (lastCheck = Date.now()) : Date.now() - lastCheck < 20000)) e.waitUntil(refresh(key, cache, hit.clone()).catch(() => {}));
      return hit;
    }
    try { return await refresh(key, cache, null); }
    catch (err) { return (await cache.match('index.html')) || Response.error(); }
  })());
});
