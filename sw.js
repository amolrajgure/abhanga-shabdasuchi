// Keeps every file of the app on the phone; cache-first, so it works with no internet.
const VERSION = "v-c6c5c2e069cf";
const FILES = ["./", "index.html", "style.css", "books.js", "app.js", "words-all.js", "data-bhajan.js", "data-dasbodh.js", "data-eknath.js", "data-gatha.js", "data-haripath.js", "data-manache.js", "data-namdev.js", "data-nityapath.js", "data-tukaram.js", "data.js", "meanings-bhajan.js", "meanings-eknath.js", "meanings-haripath.js", "meanings-manache.js", "meanings-nityapath.js", "meanings.js", "pwa.js", "manifest.webmanifest", "icon-192.png", "icon-512.png", "apple-touch-icon.png", "share-qr.svg"];
self.addEventListener("install", (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(VERSION);
    let ok = true;
    // cache: "reload" = fresh from the server, not the browser cache
    try { await c.addAll(FILES.map((f) => new Request(f, { cache: "reload" }))); }  catch (err) { ok = false; }
    const tell = async (m) => (await self.clients.matchAll({ includeUncontrolled: true })).forEach((x) => x.postMessage(m));
    await tell(ok ? "cached" : "failed");
    if (!ok) throw new Error("cache incomplete");
    self.skipWaiting();
  })());
});
self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== VERSION) await caches.delete(k);
    await self.clients.claim();
  })());
});
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  e.respondWith((async () => {
    const c = await caches.open(VERSION);
    const hit = await c.match(e.request, { ignoreSearch: true });
    if (hit) return hit;
    try { return await fetch(e.request); }
    catch (err) { return (await c.match("index.html")) || Response.error(); }
  })());
});
