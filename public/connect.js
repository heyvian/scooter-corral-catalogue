// Served only by the private field service. Never send credentials, private
// catalogue entries or progress to the other window.
const site = new URL("https://heyvian.github.io/scooter-corral-catalogue/");
const allow = document.getElementById("allow"),
  status = document.getElementById("status");
let client = window.opener,
  approved = false,
  port,
  request;
async function send() {
  if (!approved || !port || request) return;
  const destination = port;
  request = new AbortController();
  const timer = setTimeout(() => request?.abort(), 20000);
  try {
    const res = await fetch("/feeds", {
      cache: "no-store",
      signal: request.signal,
    });
    if (!res.ok) throw Error();
    const feeds = await res.json();
    if (!Array.isArray(feeds) || !feeds.length) throw Error();
    if (destination !== port) return;
    destination.postMessage({ feeds });
    status.textContent =
      feeds.reduce((sum, f) => sum + f.pins.length, 0) +
      " listings sent. Return to the Pages tab and keep this window open for updates.";
  } catch {
    destination.postMessage({ error: true });
    status.textContent =
      "Listings unavailable. Check your sign-in and try connecting again.";
  } finally {
    clearTimeout(timer);
    request = null;
  }
}
function disconnect() {
  approved = false;
  request?.abort();
  port?.postMessage({ end: true });
  port?.close();
  port = null;
  allow.textContent = "Show listings on Pages";
  status.textContent = "Disconnected.";
}
window.addEventListener("message", (event) => {
  if (
    !approved ||
    event.origin !== site.origin ||
    event.source !== client ||
    event.data !== "scout:accept" ||
    !event.ports[0]
  )
    return;
  port?.close();
  port = event.ports[0];
  port.onmessage = (e) => {
    if (e.data === "refresh") send();
    if (e.data === "stop") disconnect();
  };
  send();
});
allow.onclick = () => {
  if (approved) return disconnect();
  approved = true;
  allow.textContent = "Disconnect";
  if (client && !client.closed) {
    client.postMessage("scout:ready", site.origin);
    status.textContent = "Connecting…";
  } else {
    // A sign-in redirect may have detached the original tab.
    site.hash = "field=" + location.host + "&fromPrivate=1";
    client = window.open(site.href, "_blank");
    status.textContent = client
      ? "Switch to the new Pages tab."
      : "Allow the Pages tab to open, then reconnect.";
    if (!client) {
      approved = false;
      allow.textContent = "Show listings on Pages";
    }
  }
};
window.addEventListener("pagehide", disconnect);
