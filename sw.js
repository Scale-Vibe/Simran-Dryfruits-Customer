/* Simran Dryfruits — Customer Portal Service Worker (network-first, never serves stale pages while online) */
const CACHE = 'simran-customer-v4';
const ASSETS = ['./', './simran.png', './manifest.json'];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE)
      .then(c => Promise.allSettled(ASSETS.map(a => c.add(a))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(ks => Promise.all(ks.filter(k => k.startsWith('simran-customer-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  if (new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(
    // cache:'no-store' bypasses the browser HTTP cache (GitHub Pages keeps files for 10 minutes)
    fetch(new Request(req.url, { cache: 'no-store', credentials: 'same-origin' }))
      .then(res => {
        if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {}); }
        return res;
      })
      .catch(() => caches.match(req).then(r => r || caches.match('./')).then(r => r || Response.error()))
  );
});
/* ===== SIMRAN web push (FCM data-only). PASTE AT THE END of your existing sw.js, keep everything already in it. =====
   - Do NOT add firebase-messaging-sw.js and do NOT importScripts the Firebase SDK here: this native handler is the only one.
   - Icon path is relative to this worker file; ./simran.png must exist next to sw.js.
   - If your sw.js already has a 'push' or 'notificationclick' listener, delete the old one. */
self.addEventListener('push', event => {
  let d = {};
  try { const p = event.data ? event.data.json() : {}; d = p.data || {}; } catch (e) {}   // FCM data-only: fields live in .data
  const title = d.title || 'Simran Dryfruits & Daily Needs';
  const options = {
    body: d.body || '',
    icon: './simran.png',
    tag: d.tag || 'sd-order',          // one notification per order + status
    renotify: true,
    vibrate: [200, 100, 200],          // helps Android show it as a pop-up banner
    silent: false,
    data: { url: d.url || './#track' } // never contains the order code
  };
  event.waitUntil(Promise.all([
    self.registration.showNotification(title, options),   // always shown (required on iPhone)
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => list.forEach(c => c.postMessage({ type: 'sd-push' })))
  ]));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const target = new URL((event.notification.data && event.notification.data.url) || './#track', self.registration.scope).href;
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    const c = list.find(x => x.url.indexOf(self.registration.scope) === 0);
    if (c) { c.postMessage({ type: 'sd-open' }); return c.focus(); }
    return self.clients.openWindow(target);
  }));
});
