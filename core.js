export function distance(a, b) {
  const rad = Math.PI / 180;
  return (
    12742000 *
    Math.asin(
      Math.sqrt(
        Math.sin(((a.lat - b.lat) * rad) / 2) ** 2 +
          Math.cos(a.lat * rad) *
            Math.cos(b.lat * rad) *
            Math.sin(((a.lon - b.lon) * rad) / 2) ** 2,
      ),
    )
  );
}
export async function rank(origin, items, walk) {
  const byLine = items
    .map((p) => ({ ...p, line: distance(origin, p) }))
    .sort((a, b) => a.line - b.line);
  const ranked = [],
    unknown = [];
  for (let i = 0; i < byLine.length; i += 35) {
    const batch = byLine.slice(i, i + 35);
    const group = batch.length === 1 ? [batch[0], batch[0]] : batch;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const values = await walk(origin, group);
        if (!Array.isArray(values) || values.length !== group.length)
          throw Error();
        batch.forEach((p, j) => {
          if (Number.isFinite(values[j]) && values[j] >= 0)
            ranked.push({ ...p, metres: values[j] * 1000 });
        });
        break;
      } catch {
        if (attempt) unknown.push(...batch);
      }
    }
  }
  return ranked.sort((a, b) => a.metres - b.metres).concat(unknown);
}
export function photoOptions(pins, g) {
  const options = pins
    .map((pin) => ({ pin, m: distance(g, pin) }))
    .sort((a, b) => a.m - b.m);
  const best = options[0];
  return {
    options,
    suggestion:
      best?.m <= 30 && (!options[1] || options[1].m - best.m >= 12)
        ? best.pin
        : null,
  };
}
export function needsPhoto(p, rows, today = Date.now()) {
  if (["removed", "no art"].includes(sharedVisit(p))) return false;
  return !rows.some(
    (v) =>
      v.site === p.id &&
      v.work === p.work &&
      v.source !== "remote" &&
      v.status === "Artwork present" &&
      v.photos.length &&
      today - Date.parse(v.date) < 365 * 86400000,
  );
}
export function segmentDistance(p, a, b) {
  const dx = Math.cos((p.lat * Math.PI) / 180),
    x = (b[1] - a[1]) * dx,
    y = b[0] - a[0];
  const t = Math.min(
    1,
    Math.max(
      0,
      ((p.lon - a[1]) * dx * x + (p.lat - a[0]) * y) / (x * x + y * y || 1),
    ),
  );
  return distance(p, { lat: a[0] + t * y, lon: a[1] + t * (b[1] - a[1]) });
}
export function decode(s) {
  let i = 0,
    x = 0,
    y = 0,
    out = [];
  function read() {
    let v = 0,
      n = 0,
      c;
    do {
      c = s.charCodeAt(i++) - 63;
      v |= (c & 31) << n;
      n += 5;
    } while (c >= 32);
    return v & 1 ? ~(v >> 1) : v >> 1;
  }
  while (i < s.length) {
    x += read();
    y += read();
    out.push([x / 1e6, y / 1e6]);
  }
  return out;
}

// Shared observations are independent of the private progress dictionary.
export function sharedVisit(p) {
  if (!p.site || p.source === "remote") return;
  switch (p.status) {
    case "Artwork present":
      return "visited";
    case "No artwork":
      return "no art";
    case "Couldn’t find corral":
      return "missed";
    case "Removed or relocated":
      return "removed";
  }
}

export function walkState(p, progress, deviceOnly = false) {
  const own = progress[p.id];
  if (deviceOnly || (own && own !== "skip")) return own;
  return sharedVisit(p) || own;
}

const roads = (s) =>
  (s || "")
    .match(
      /^(\d+)(?:st|nd|rd|th)?\s+ave(?:nue)?\s*(?:and|&|\+)\s*(\d+[a-z]?)(?:st|nd|rd|th)?\s+st(?:reet)?\b/i,
    )
    ?.slice(1)
    .join("/")
    .toLowerCase();

// Display-only matching. Preserve all shared sites and never use a single
// observation to cover multiple operator corners.
export function coveredListings(pins, sites) {
  const matches = new Set();
  const taken = new Set(pins.filter((p) => p.provider).map((p) => p.id));
  const pairs = [];
  for (const p of pins) {
    if (!p.provider || !roads(p.title)) continue;
    for (const v of sites) {
      if (
        taken.has(v.id) ||
        !["visited", "no art"].includes(sharedVisit(v)) ||
        roads(p.title) !== roads(v.title)
      )
        continue;
      const corner = v.title.match(/\b(NE|NW|SE|SW) corner\b/i)?.[1];
      if (
        corner &&
        p.corner &&
        !p.corner.toUpperCase().includes(corner.toUpperCase())
      )
        continue;
      const metres = distance(p, v);
      if (metres <= 20) pairs.push({ p, v, metres });
    }
  }
  for (const { p, v } of pairs.sort((a, b) => a.metres - b.metres)) {
    if (matches.has(p.id) || taken.has(v.id)) continue;
    matches.add(p.id);
    taken.add(v.id);
  }
  return matches;
}

// Pilot pins stand for intersections, never individual verified corners.
// Suppress only the generic lead, never either of two observed sites.
export function coveredPilot(p, sites) {
  if (!p.pilot) return false;
  const key = roads(p.title);
  return (
    !!key &&
    sites.some(
      (v) =>
        ["visited", "no art"].includes(sharedVisit(v)) &&
        roads(v.title) === key &&
        distance(p, v) < 65,
    )
  );
}

// The API returns newest submissions first. Keep that order for same-day ties.
export function catalogueCards(visits, matches = () => true) {
  const groups = new Map();
  for (const visit of visits) {
    const key = visit.site || visit.id;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(visit);
  }
  return Array.from(groups.values()).flatMap((group) => {
    group.sort((a, b) => b.date.localeCompare(a.date));
    const visit = group.find(matches);
    if (!visit) return [];
    const cover =
      group.find(
        (x) =>
          x.work === visit.work && x.photos.length && x.source !== "remote",
      ) ||
      (visit.photos.length
        ? visit
        : group.find((x) => x.work === visit.work && x.photos.length));
    return [{ visit, cover }];
  });
}
