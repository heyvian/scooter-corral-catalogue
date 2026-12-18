const version = "corral-scout-18193141851210572";
const files = [
  "/", "/index.html", "/move.html",
  "/app.js",
  "/community.js",
  "/scan.js",
  "/imagery.js",
  "/recognition.js",
  "/pages.js",
  "/core.js",
  "/icons.js",
  "/style.css",
  "/font.woff2",
  "/sky.svg",
  "/leaflet/leaflet.js",
  "/leaflet/leaflet.css",
].map((file) => new URL("." + file, self.registration.scope).pathname);
self.oninstall = (e) =>
  e.waitUntil(
    caches
      .open(version)
      .then((c) =>
        c.addAll(files.map((file) => new Request(file, { cache: "reload" }))),
      )
      .then(() => self.skipWaiting()),
  );
self.onactivate = (e) =>
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys())
        if (/^corral-scout-[0-9]+$/.test(k) && k !== version)
          await caches.delete(k);
      await self.clients.claim();
    })(),
  );
self.onfetch = (e) => {
  const url = new URL(e.request.url);
  if (url.origin === location.origin && files.includes(url.pathname))
    e.respondWith(
      fetch(e.request, { cache: "no-cache" }).catch(async () => {
        const cache = await caches.open(version);
        return (await cache.match(url.pathname)) || Response.error();
      }),
    );
};
