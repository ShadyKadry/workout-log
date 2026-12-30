// Offline support: the app opens from the files stored on this device, so it
// starts at once with a weak signal or none. All files come from one version,
// never a mix. Bump VERSION whenever any file below changes: the new version then
// downloads in the background and js/updates.js switches to it.
const VERSION = 'v1.5.0';
const CACHE = `workout-log-${VERSION}`;
const FILES = [
  './', 'index.html', 'manifest.webmanifest', 'css/styles.css',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png',
  'js/app.js', 'js/store.js', 'js/dates.js', 'js/parse.js', 'js/exercises.js', 'js/workouts.js', 'js/docx.js', 'js/ai.js', 'js/plan.js', 'js/coach.js', 'js/trainer.js',
  'js/ui.js', 'js/demo.js', 'js/sync.js', 'js/merge.js', 'js/safe-save.js', 'js/shell.js', 'js/updates.js', 'js/sync-alert.js', 'js/crypto.js',
  'js/views/train.js', 'js/views/history.js', 'js/views/progress.js', 'js/views/settings.js', 'js/views/copy.js',
];
self.addEventListener('install', (event) => {
  // 'reload' skips the browser's own cache, which may still have the last version.
  event.waitUntil(caches.open(CACHE)
    .then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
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
  event.respondWith(answer(event.request));
});

async function answer(request) {
  // Only this version's files: the other apps on this site have caches too.
  const cache = await caches.open(CACHE);
  const hit = await cache.match(request, { ignoreSearch: true });
  if (hit) return hit;
  try {
    return await fetch(request);
  } catch {
    return (request.mode === 'navigate' && await cache.match('index.html')) || Response.error();
  }
}
