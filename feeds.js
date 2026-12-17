const urls = {
  Lime: "https://data.lime.bike/api/partners/v2/gbfs/calgary/gbfs.json",
  Bird: "https://mds.bird.co/gbfs/v2/public/calgary/gbfs.json",
};
export const valid = ({ lat, lon }) =>
  Number.isFinite(lat) &&
  Number.isFinite(lon) &&
  lat > 50.7 &&
  lat < 51.4 &&
  lon > -114.5 &&
  lon < -113.7;
export function normalize(provider, doc, now = Date.now()) {
  const { data, last_updated: updated } = doc;
  if (
    !Array.isArray(data?.stations) ||
    !Number.isFinite(updated) ||
    updated * 1000 > now + 120000
  )
    throw Error("Invalid station response");
  let pins = [],
    flagged = 0,
    seen = new Set();
  for (const s of data.stations) {
    if (typeof s?.name !== "string") {
      flagged++;
      continue;
    }
    if (!/corral/i.test(s.name)) continue;
    const id = provider + ":" + s.station_id;
    if (!valid(s) || !s.station_id || seen.has(id)) {
      flagged++;
      continue;
    }
    seen.add(id);
    const split = s.name.indexOf(" - "),
      area = split < 0 ? "" : s.name.slice(0, split),
      label = s.name.slice(split < 0 ? 0 : split + 3);
    const corner = label.match(/\[([^\]]*corner[^\]]*)\]/i)?.[1] || "";
    pins.push({
      id,
      provider,
      station_id: s.station_id,
      name: s.name,
      area,
      corner,
      title:
        label
          .replace(/\[?corral\]?/gi, "")
          .replace("[" + corner + "]", "")
          .trim()
          .replace(/\s+/g, " ") || s.name,
      lat: s.lat,
      lon: s.lon,
      capacity: s.capacity,
      updated,
      retrieved: now,
      central: /^beltline$/i.test(area) || /^17 ave/i.test(label),
    });
  }
  if (flagged && !pins.length) throw Error("Invalid stations");
  return {
    provider,
    updated,
    retrieved: now,
    pins,
    flagged,
    total: data.stations.length,
    stale: now - updated * 1000 > 300000,
  };
}
async function get(url) {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(8500),
    redirect: "error",
  });
  if (!res.ok) throw Error("HTTP " + res.status);
  const d = await res.json();
  if (!/^2\./.test(d.version)) throw Error("Unsupported GBFS version");
  return d;
}
export function source(provider, read = get) {
  let pending,
    next = 0,
    failures = 0,
    good,
    error,
    expiry;
  async function refresh() {
    try {
      const d = await read(urls[provider]);
      const url = (d.data?.en || Object.values(d.data || {})[0])?.feeds?.find(
        (f) => f.name === "station_information",
      )?.url;
      if (!url || new URL(url).origin !== new URL(urls[provider]).origin)
        throw Error("Check discovery URL");
      const doc = await read(url),
        result = normalize(provider, doc);
      next = Date.now() + 1000 * Math.max(55, d.ttl || 0, doc.ttl || 0);
      if (result.updated * 1000 < Date.now() - 600000)
        throw Error("Expired feed");
      good = result;
      error = null;
      failures = 0;
      clearTimeout(expiry);
      expiry = setTimeout(
        () => (good = null),
        Math.max(0, result.updated * 1000 + 599000 - Date.now()),
      ).unref();
    } catch (e) {
      error = e.message;
      next = Math.max(
        next,
        Date.now() + Math.min(300000, 15000 * 2 ** failures++),
      );
    }
  }
  return async () => {
    if (Date.now() >= next)
      await (pending ??= refresh().finally(() => (pending = null)));
    return {
      ...(good || { provider, pins: [] }),
      error,
      stale: !!error || (!!good && Date.now() - good.updated * 1000 > 300000),
    };
  };
}
if (import.meta.main)
  for (const provider in urls) {
    const { pins, total, error, stale } = await source(provider)();
    console.log({
      provider,
      total,
      matches: pins.length,
      central: pins.filter((s) => s.central).length,
      error,
      stale,
    });
    if (error) process.exitCode = 1;
  }
