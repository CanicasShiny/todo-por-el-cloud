const CACHE_NAME = "todo-por-el-cloud-v5";
const ASSETS = [
  "./",
  "./index.html",
  "./style.css?v=5",
  "./game.js?v=5",
  "./manifest.json",
  "./mazo_cloud.csv?v=5"
];

self.addEventListener("install", e => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE_NAME).then(c => c.addAll(ASSETS)).catch(() => {}));
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", e => {
  e.respondWith(
    fetch(e.request).catch(() => caches.match(e.request))
  );
});