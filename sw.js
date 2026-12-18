const version = "corral-scout-17";
const files = [
  "/",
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
self.onactivate = (e) => e.waitUntil(self.clients.claim());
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
