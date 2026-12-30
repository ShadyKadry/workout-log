// Offline support: network first (always fresh when online), cache as fallback.
// Bump VERSION whenever any file below changes so phones pick up the update.
const VERSION = 'v1.4.1';
const CACHE = `workout-log-${VERSION}`;
const FILES = [
  './', 'index.html', 'manifest.webmanifest', 'css/styles.css',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png',
  'js/app.js', 'js/store.js', 'js/dates.js', 'js/parse.js', 'js/exercises.js', 'js/workouts.js', 'js/docx.js', 'js/ai.js', 'js/plan.js', 'js/coach.js', 'js/trainer.js',
  'js/ui.js', 'js/demo.js', 'js/sync.js', 'js/merge.js', 'js/safe-save.js', 'js/sync-alert.js', 'js/crypto.js',
  'js/views/train.js', 'js/views/history.js', 'js/views/progress.js', 'js/views/settings.js', 'js/views/copy.js',
];
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('workout-log-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET' || new URL(event.request.url).origin !== location.origin) return;
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(event.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(event.request, { ignoreSearch: true }).then((hit) => hit || caches.match('index.html'))),
  );
});
