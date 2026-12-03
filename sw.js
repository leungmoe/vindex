// Keeps the iPhone app working offline. Bump VERSION when the app files change.
const VERSION = 'vindex-5';
const FILES = ['./', 'index.html', 'app.css', 'app.js', 'cover.js', 'frame.js', 'csv.js', 'store-dropbox.js', 'manifest.webmanifest',
  'fonts/archivo.woff2', 'fonts/archivo-ext.woff2', 'fonts/fraunces.woff2', 'fonts/fraunces-italic.woff2', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION && k !== 'vx-images').map(k => caches.delete(k)))).then(() => self.clients.claim())); });
let downUntil = 0; // after one failure, skip the host for 30s so a hung site doesn't stall every file
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  // App files: use the network when online so updates arrive, but fall back to the saved copy
  // if the host is unreachable, slow (4s), or returns an error page. Error pages are never saved.
  const saved = () => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('index.html'));
  if (Date.now() < downUntil) return e.respondWith(saved().then(r => r || fetch(e.request)));
  const net = Promise.race([fetch(e.request), new Promise((_, no) => setTimeout(() => no(new Error('slow')), 4000))])
    .then(r => { if (!r.ok) throw new Error('bad ' + r.status); const c = r.clone(); caches.open(VERSION).then(x => x.put(e.request, c)); return r; });
  e.respondWith(net.catch(() => { downUntil = Date.now() + 30000; return saved(); }).then(r => r || fetch(e.request)));
});
