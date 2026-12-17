const version = "corral-scout-10";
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
      .then((c) => c.addAll(files))
      .then(() => self.skipWaiting()),
  );
self.onactivate = (e) => e.waitUntil(self.clients.claim());
self.onfetch = (e) => {
  const url = new URL(e.request.url);
  if (url.origin === location.origin && files.includes(url.pathname))
    e.respondWith(fetch(e.request).catch(() => caches.match(url.pathname)));
};
