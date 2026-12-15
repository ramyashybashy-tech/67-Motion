// 67 Motion Studio service worker.
// Caches the app shell so it opens like an app. API calls always go to the network.
const CACHE = 'soulmotion-shell-v7';
const SHELL = [
  '/', '/index.html', '/styles.css', '/theme.css',
  '/js/app.js', '/js/home.js', '/js/editor.js', '/js/ui.js', '/js/store.js',
  '/js/effects.js', '/js/renderer.js', '/js/theme.js', '/js/textfx.js',
  '/js/fxrecipes.js', '/js/fxutil.js', '/js/fxwarp.js', '/js/fxpixel.js', '/js/fx3d.js', '/js/fxpatterns.js', '/js/fxengine.js',
  '/data/effects.json', '/data/library.json', '/data/sounds.json', '/data/models.json',
  '/manifest.webmanifest', '/assets/img/logo-192.png', '/assets/img/app-icon-192.png',
  '/assets/img/app-icon-512.png', '/assets/img/apple-touch-icon-67.png', '/assets/img/logo.png',
  '/assets/img/christmas-night.png', '/assets/fonts/SpaceGrotesk.ttf'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(SHELL).catch(() => {})).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('soulmotion-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return; // AI and health go straight to the server

  // Pages, code, styles and data: network first, fall back to cache when offline.
  if (req.mode === 'navigate' || /\.(json|webmanifest|css|js)$/.test(url.pathname)) {
    event.respondWith(
      fetch(req).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      }).catch(() => caches.match(req).then((hit) => hit || caches.match('/index.html')))
    );
    return;
  }

  // Images, video, fonts: cache first with a size cap. Range requests skip the cache.
  if (req.headers.get('range')) return;
  event.respondWith(
    caches.match(req).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((res) => {
        if (res && res.ok && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE).then(async (c) => {
            await c.put(req, copy);
            const keys = await c.keys();
            if (keys.length > 260) await Promise.all(keys.slice(0, keys.length - 260).map((k) => c.delete(k)));
          }).catch(() => {});
        }
        return res;
      });
    })
  );
});
