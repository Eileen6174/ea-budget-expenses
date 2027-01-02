const CACHE = "ea-budget-expenses-v22";
const ASSETS = ["./work-data.js?v=1","./work.js?v=1","./work.css?v=1","./bank.js?v=21","./bank.css?v=21","./vendor/tesseract.min.js","./vendor/write-excel-file.min.js","./vendor/worker.min.js","./vendor/tesseract-core-lstm.wasm.js","./vendor/eng.traineddata.gz","./", "./online.js?v=18", "./profiles.js?v=18", "./church.js?v=17", "./rotation.js?v=15", "./personal.css?v=14", "./index.html", "./manifest.webmanifest", "./icons/icon.svg", "./icons/icon-192.png", "./icons/icon-512.png", "./icons/apple-touch-icon.png"];

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS)));
  self.skipWaiting();
});

self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key)))));
  self.clients.claim();
});

self.addEventListener("fetch", event => {
  if (new URL(event.request.url).origin !== self.location.origin || event.request.method !== "GET") return;
  if (event.request.mode === "navigate") {
    event.respondWith(
      fetch(event.request).then(response => {
        const copy = response.clone();
        caches.open(CACHE).then(cache => cache.put("./index.html", copy));
        return response;
      }).catch(() => caches.match("./index.html"))
    );
    return;
  }
  event.respondWith(
    caches.match(event.request).then(cached => cached || fetch(event.request).then(response => {
      const copy = response.clone();
      caches.open(CACHE).then(cache => cache.put(event.request, copy));
      return response;
    }).catch(() => caches.match("./index.html")))
  );
});
