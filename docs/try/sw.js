// Keeps the try-out working without a connection once it has been opened: each file is answered from this
// device's copy straight away, and fetched again in the background so the next visit has the newest one.
// The version below changes with every release (tools/build_docs.py writes it), which starts a fresh copy.
const VERSION = "1.13.0"
const CACHE = "wake-up-try-" + VERSION
const FILES = ["./", "index.html", "app.js", "timeline.js", "backgrounds.js", "backdrop.js", "card.css", "manifest.webmanifest", "../icons/icon-192.png", "../icons/icon.svg",
  "../site.css", "../stars.js", "../fonts/DMMono-Regular.ttf", "../fonts/DMMono-Medium.ttf", "../fonts/Outfit.ttf",
  "../fonts/Nunito.ttf", "../fonts/Poppins-Bold.ttf"]

self.addEventListener("install", e => {
  // "reload" skips the browser's own HTTP cache, so a new version never starts from yesterday's files.
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: "reload" })))).then(() => self.skipWaiting()))
})
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith("wake-up-try-") && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()))
})
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return
  // One copy per file: kept without its query, so "app.js?v=2" doesn't add a second app.js.
  const url = new URL(e.request.url), key = url.origin + url.pathname
  const fresh = caches.open(CACHE).then(cache => fetch(e.request)
    .then(r => r.ok ? cache.put(key, r.clone()).then(() => r) : r))
  // The background fetch is part of the event, so the browser lets it finish and save.
  e.waitUntil(fresh.catch(() => {}))
  e.respondWith(caches.open(CACHE).then(async cache => {
    const kept = await cache.match(e.request, { ignoreSearch: true })
    return kept || fresh
  }))
})
