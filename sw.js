// Ouvre le jeu depuis le téléphone, puis récupère la dernière version en arrière-plan
// pour l'ouverture suivante.
const CACHE = 'imposteur';
const FILES = [
  './', 'style.css', 'app.js', 'game.js', 'words.js', 'private-jokes.js',
  'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  const refresh = caches.open(CACHE).then(async (cache) => {
    const response = await fetch(request.url, { cache: 'no-cache' });
    if (response.ok) await cache.put(request, response.clone());
    return response;
  });
  event.waitUntil(refresh.catch(() => {}));
  event.respondWith(caches.match(request, { ignoreSearch: true }).then((hit) => hit ?? refresh));
});
