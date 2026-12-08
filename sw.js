const scope = self.registration.scope;
const prefix = `songjian:${scope}:`;
const version = `${prefix}v1`;
const urls = [ './', './index.html', './styles.css', './audio.js', './app.js', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png' ].map(path => new URL(path, scope).href);
const known = new Set(urls);

self.addEventListener('install', event => {
  event.waitUntil(caches.open(version).then(cache => cache.addAll(urls.map(url => new Request(url, { cache: 'reload' })))));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    await Promise.all((await caches.keys()).filter(key => key.startsWith(prefix) && key !== version).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (!url.href.startsWith(scope)) return;
  const clean = url.origin + url.pathname;
  if (!known.has(clean)) return;
  event.respondWith(caches.open(version).then(async cache => (await cache.match(clean)) || fetch(event.request)));
});
