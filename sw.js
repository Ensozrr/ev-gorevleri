// Service worker: uygulamanın telefona yüklenmesi ve internetsiz açılması için.
// Güncellemede buradaki, index.html ve app.js içindeki v numarasını birlikte artır.
const CACHE = 'ev-gorevleri-v10';
const ASSETS = [
  './', './index.html', './styles.css?v=10', './app.js?v=10', './store.js?v=10', './firebase-config.js',
  './manifest.webmanifest', './icons/altin.png', './icons/icon-180.png', './icons/icon-192.png', './icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Önce ağ, yoksa önbellek: güncellemeler hemen gelir, internet yokken de açılır.
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    fetch(req, { cache: 'no-cache' })
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy));
        return res;
      })
      .catch(() => caches.match(req).then((r) => r || caches.match('./index.html')))
  );
});
