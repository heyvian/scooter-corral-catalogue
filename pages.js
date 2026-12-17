// Public mode starts with City intersections. Live data requires a private connection.
let intersections;
export async function pilot() {
  if (!intersections) {
    const response = await fetch(
      "https://data.calgary.ca/resource/qr97-4jvx.json?firstroad=17%20AVENUE&quadrant=SW&$select=secondroad,latitude,longitude",
      { signal: AbortSignal.timeout(10000) },
    );
    if (!response.ok) throw Error();
    const rows = await response.json();
    const locations = new Map();
    for (const row of rows) {
      const number = row.secondroad.match(/^([4-8]) STREET$/)?.[1];
      if (
        !number ||
        !Number.isFinite(+row.latitude) ||
        !Number.isFinite(+row.longitude)
      )
        continue;
      locations.set(number, {
        id: "pilot-" + number,
        lat: +row.latitude,
        lon: +row.longitude,
        title: "17 Ave + " + number + " St SW",
        area: "Pilot area",
        corner: "Unverified",
        central: true,
        pilot: true,
      });
    }
    intersections = [...locations.values()];
  }
  return intersections;
}
export async function route({ origin, targets }) {
  const single = targets.length === 1;
  const params = {
    costing: "pedestrian",
    units: "kilometers",
    ...(single
      ? { locations: [origin, ...targets] }
      : { sources: [origin], targets }),
  };
  const r = await fetch(
    "https://valhalla1.openstreetmap.de/" +
      (single ? "route" : "sources_to_targets"),
    {
      method: "POST",
      body: JSON.stringify(params),
      signal: AbortSignal.timeout(12000),
    },
  );
  if (!r.ok) throw Error();
  const data = await r.json();
  return single ? data.trip : data.sources_to_targets[0].map((x) => x.distance);
}

// Only accept a channel from the particular owner-selected Cloud window.
// A fresh port binds updates to this document even if the tab navigates.
export function fieldConnection(update, notice) {
  const validHost = (host) =>
    /^[a-z0-9]+--3000--preview[.]chatgpt[.]site$/.test(host);
  const params = new URLSearchParams(location.hash.slice(1));
  const incoming = params.get("field");
  if (validHost(incoming)) {
    localStorage.scoutFieldHost = incoming;
    history.replaceState(null, "", location.pathname);
  }
  let source, origin, port, timeout;
  function disconnect() {
    clearTimeout(timeout);
    port?.postMessage("stop");
    port?.close();
    port = null;
    source = null;
    update(null);
  }
  function request() {
    if (!port) return;
    if (!source || source.closed) {
      disconnect();
      return;
    }
    port.postMessage("refresh");
  }
  function accept() {
    const channel = new MessageChannel();
    port?.close();
    port = channel.port1;
    port.onmessage = ({ data }) => {
      clearTimeout(timeout);
      if (data?.end) {
        disconnect();
        return;
      }
      if (
        data?.error ||
        !Array.isArray(data?.feeds) ||
        !data.feeds.every(
          (f) => ["Lime", "Bird"].includes(f.provider) && Array.isArray(f.pins),
        )
      ) {
        disconnect();
        notice("Live listings unavailable. Reconnect the field map.");
        return;
      }
      update(data.feeds);
    };
    source.postMessage("scout:accept", origin, [channel.port2]);
    timeout = setTimeout(() => {
      disconnect();
      notice("Connection timed out. Try again.");
    }, 25000);
  }
  window.addEventListener("message", (event) => {
    if (
      source &&
      event.source === source &&
      event.origin === origin &&
      event.data === "scout:ready"
    )
      accept();
  });
  if (
    validHost(incoming) &&
    params.get("fromPrivate") === "1" &&
    window.opener
  ) {
    source = window.opener;
    origin = "https://" + incoming;
    accept();
  }
  window.addEventListener("pagehide", () => {
    if (port) disconnect();
  });
  return {
    validHost,
    disconnect,
    request,
    open(host) {
      if (!validHost(host)) return;
      origin = "https://" + host;
      source = window.open(origin + "/connect.html", "_blank");
      if (!source) notice("Allow a new tab to connect your private field map.");
      else notice("Choose “Show listings on Pages” in the private tab.");
    },
  };
}
