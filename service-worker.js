/* Service worker: офлайн-режим для Никотинового календаря.
   Стратегия stale-while-revalidate: мгновенно отдаем кэш, в фоне обновляем. */
const CACHE = 'nicotine-calendar-v11';
// Файлы кода и стилей: сначала сеть, при офлайне — кэш.
// Иначе после обновления приложения браузер один сеанс показывает устаревший JS.
const NETWORK_FIRST = ['./app.js', './styles.css', './manifest.webmanifest'];
const ASSETS = [
  './',
  './index.html',
  './styles.css',
  './theme.css',
  './app.js',
  './icon.svg',
  './bg-light.svg',
  './bg-dark.svg',
  './manifest.webmanifest'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;

  // Навигация: сеть, при офлайне — кэшированная страница
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put('./index.html', copy));
          return res;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  const urlPath = new URL(req.url).pathname.split('/').pop();
  if (NETWORK_FIRST.includes('./' + urlPath)) {
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req).then((c) => c || caches.match('./index.html')))
    );
    return;
  }

  // Остальное (svg и т.п.): кэш + фоновое обновление
  e.respondWith(
    caches.match(req).then((cached) => {
      const network = fetch(req)
        .then((res) => {
          if (res && res.ok && new URL(req.url).origin === self.location.origin) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});
