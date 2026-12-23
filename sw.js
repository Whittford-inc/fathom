/* Fathom offline-capable network-first service worker */
const CACHE_NAME = "fathom-pwa-v47";
const PRECACHE_URLS = [
  "./",
  "./index.html",
  "./sound.js",
  "./autocomplete.js",
  "./upgrades.js",
  "./stats.js",
  "./settings.js",
  "./party_mechanics.js",
  "./custom_packs.js",
  "./relay.js",
  "./multiplayer.js",
  "./christmas_theme.js",
  "./bank_general_extra.js",
  "./bank_cyber.js",
  "./bank_cyber_extra.js",
  "./bank_language.js",
  "./bank_more_answers.js",
  "./bank_massive_answers.js",
  "./bank_deep_answers.js",
  "./bank_ollama_answers.js",
  "./ollama.js",
  "./bank_christmas.js",
  "./bank_summer.js",
  "./summer_theme.js",
  "./bank_jurassic.js",
  "./jurassic_theme.js",
  "./assets/ext/pack_ext.js",
  "./assets/ext/theme_ext.js",
  "./manifest.webmanifest",
  "./icon-192.png",
  "./icon-512.png",
  "./apple-touch-icon.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (!req || req.method !== "GET") return;
  let url;
  try {
    url = new URL(req.url);
  } catch (e) {
    return;
  }
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.status === 200 && res.type === "basic") {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() =>
        caches.match(req).then((cached) => {
          if (cached) return cached;
          if (req.mode === "navigate") return caches.match("./index.html");
          return undefined;
        })
      )
  );
});
