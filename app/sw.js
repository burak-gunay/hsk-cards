// Keeps a full copy of the app on the device. `npm run build` fills in these two lines.
const VERSION = '07acf6d59c';
const FILES = ["./","data/glosses.json","data/hsk1.json","data/hsk2.json","data/hsk3.json","data/levels.json","icons/icon-180.png","icons/icon-192.png","icons/icon-512.png","index.html","js/alike.js","js/answers.js","js/app.js","js/audio.js","js/deck.js","js/dom.js","js/fanfare.js","js/loop.js","js/parts.js","js/quiz.js","js/settings.js","js/srs.js","js/store.js","js/study.js","js/words.js","manifest.webmanifest","style.css"];
const PREFIX = 'hsk-cards-';
const CACHE = PREFIX + VERSION;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== location.origin) return;
  event.respondWith(
    caches.open(CACHE)
      .then((cache) => cache.match(event.request, { ignoreSearch: true }))
      .then((hit) => hit || fetch(event.request)),
  );
});
