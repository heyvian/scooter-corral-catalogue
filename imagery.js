import { inspectPhoto } from "./recognition.js";
const radius = 40;
// The City announced its 17 Avenue pilot in July 2024. Require a capture
// date accurate to at least the month, never an upload date.
export function captureDate(value) {
  const iso = plain(value).match(/^(\d{4}-\d{2})(-\d{2})?(?:$|[T ])/);
  if (!iso || iso[1] < "2024-07") return null;
  const date = iso[1] + (iso[2] || "-01");
  const parsed = Date.parse(date);
  if (
    !Number.isFinite(parsed) ||
    new Date(parsed).toISOString().slice(0, 10) !== date ||
    parsed > Date.now()
  )
    return null;
  return iso[1] + (iso[2] || "");
}
import { distance } from "./core.js";

export function linksFor({ lat, lon, title, area }) {
  const coords = lat + "," + lon;
  const place = [
    title === "Map location" ? "" : title?.replaceAll("+", " "),
    area === "Pilot area" || area === "Calgary" ? "" : area,
    "Calgary",
  ]
    .filter(Boolean)
    .join(" ");
  const query = encodeURIComponent(place + " scooter corral");
  const social = encodeURIComponent(
    place +
      ' ("scooter corral" OR "BUMP Festival") (site:instagram.com OR site:facebook.com OR site:reddit.com OR site:tiktok.com)',
  );
  return [
    [
      "Google Maps",
      "https://www.google.com/maps/search/?api=1&query=" + coords,
    ],
    [
      "Mapillary",
      "https://www.mapillary.com/app/?lat=" + lat + "&lng=" + lon + "&z=18",
    ],
    [
      "Flickr map",
      "https://www.flickr.com/map/?fLat=" + lat + "&fLon=" + lon + "&zl=17",
    ],
    ["Google Images", "https://www.google.com/search?tbm=isch&q=" + query],
    ["Social posts", "https://www.google.com/search?q=" + social],
    ["Reddit", "https://www.reddit.com/search/?q=" + query],
    ["BUMP project", "https://yycbump.ca/projects/e-scooter-corrals/"],
  ];
}
async function load(url) {
  const response = await fetch(url, {
    credentials: "omit",
    referrerPolicy: "no-referrer",
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw Error("Photo provider unavailable");
  return response.json();
}
function safe(url, hosts) {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && hosts.includes(u.hostname)
      ? u.href
      : null;
  } catch {
    return null;
  }
}
function plain(value) {
  return String(value || "")
    .replace(/<[^>]*>/g, "")
    .replaceAll("&amp;", "&")
    .trim();
}
export async function commons(p) {
  const params = new URLSearchParams({
    action: "query",
    format: "json",
    formatversion: 2,
    origin: "*",
    generator: "geosearch",
    ggsnamespace: 6,
    ggscoord: p.lat + "|" + p.lon,
    ggsradius: radius,
    ggslimit: 50,
    prop: "coordinates|imageinfo",
    iiprop: "url|extmetadata|mime",
    iiextmetadatafilter: "Artist|LicenseShortName|LicenseUrl|DateTimeOriginal",
    iiurlwidth: 500,
  });
  const data = await load("https://commons.wikimedia.org/w/api.php?" + params);
  if (data.error) throw Error();
  const results = [];
  for (const page of data.query?.pages || []) {
    const info = page.imageinfo?.[0],
      point = page.coordinates?.[0],
      meta = info?.extmetadata;
    if (
      !point ||
      !["image/jpeg", "image/png", "image/webp"].includes(info?.mime)
    )
      continue;
    const src = safe(info.thumburl, [
      "thumb.wikimedia.org",
      "upload.wikimedia.org",
    ]);
    const link = safe(info.descriptionurl, ["commons.wikimedia.org"]);
    const author = plain(meta?.Artist?.value),
      license = plain(meta?.LicenseShortName?.value);
    const date = captureDate(meta?.DateTimeOriginal?.value);
    if (!date) continue;
    const metres = distance(p, point);
    if (!src || !link || !author || !license || !(metres <= radius)) continue;
    results.push({
      src,
      link,
      metres,
      author,
      license,
      licenseUrl: safe(meta.LicenseUrl?.value, ["creativecommons.org"]),
      title: page.title.replace(/^File:/, "").replace(/\.[^.]+$/, ""),
      date,
    });
  }
  return results.sort((a, b) => a.metres - b.metres).slice(0, 6);
}
export async function street(p) {
  const params = new URLSearchParams({
    lat: p.lat,
    lng: p.lon,
    radius,
    itemsPerPage: 40,
    orderBy: "id",
    orderDirection: "DESC",
  });
  const data = await load("https://api.kartaview.org/2.0/photo/?" + params);
  const shots = [];
  for (const v of data.result.data) {
    const src = safe(v.imageLthUrl, ["cdn.kartaview.org"]);
    const date = captureDate(v.shotDate);
    if (!date) continue;
    const metres = distance(p, { lat: +v.lat, lon: +v.lng });
    if (
      !src ||
      !(metres <= radius) ||
      !/^\d+$/.test(v.sequenceId) ||
      !/^\d+$/.test(v.sequenceIndex)
    )
      continue;
    shots.push({
      src,
      metres,
      sequence: v.sequenceId,
      link:
        "https://kartaview.org/details/" + v.sequenceId + "/" + v.sequenceIndex,
      title: "Street photo",
      author: v.user?.username || "KartaView contributors",
      date,
      license: "CC BY-SA 4.0",
      licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
    });
  }
  const seen = new Set();
  return shots
    .sort((a, b) => a.metres - b.metres)
    .filter((x) => {
      if (seen.has(x.sequence)) return false;
      seen.add(x.sequence);
      return true;
    })
    .sort((a, b) => (b.date || "").localeCompare(a.date || ""))
    .slice(0, 4);
}
function external(label, href) {
  const a = document.createElement("a");
  a.textContent = label;
  a.href = href;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  return a;
}
async function searchPhotos(p, body) {
  const sources = await Promise.allSettled([street(p), commons(p)]);
  if (!body.isConnected) return;
  const rows = sources.flatMap((result) => result.value || []);
  const warning = sources.some((r) => r.status === "rejected");
  const status = document.createElement("p"),
    grid = document.createElement("div");
  grid.className = "photoGrid";
  body.replaceChildren(status, grid);
  let skipped = 0;
  for (let i = 0; i < rows.length; i += 2) {
    if (!body.isConnected) return;
    status.textContent = "Checking photos for paired panels…";
    await Promise.all(
      rows.slice(i, i + 2).map(async (item) => {
        let result;
        try {
          result = await inspectPhoto(item.src);
        } catch {
          skipped++;
          return;
        }
        if (!result || !body.isConnected) return;
        const card = document.createElement("div"),
          link = external(item.title, item.link),
          caption = document.createElement("p");
        link.prepend(result);
        caption.textContent =
          [Math.round(item.metres) + " m", item.date, item.author].join(" · ") +
          " · ";
        caption.append(
          item.licenseUrl
            ? external(item.license, item.licenseUrl)
            : item.license,
        );
        card.append(link, caption);
        grid.append(card);
      }),
    );
  }
  status.textContent = grid.childElementCount
    ? "Possible matches · Check the highlighted panels."
    : !rows.length
      ? "No eligible photos found here."
      : "No clear panel pairs detected.";
  if (warning || skipped)
    status.textContent += " Some sources or photos could not be checked.";
  if (!grid.childElementCount) grid.remove();
}
export function imagery(p, show, openStreet) {
  show(`<h2>Nearby photos</h2><strong id="where"></strong>
 <p>Only photos within 40 m, dated July 2024 or later, with a possible pair of framed artwork panels are shown.</p>
 <div id="matches" class="stack" role="status">Looking for nearby photos…</div>
 <p>Visual checks can mistake signs for panels or miss a corral. <a target="_blank" rel="noopener noreferrer" href="https://newsroom.calgary.ca/city-pilots-e-scooter-corrals-making-sidewalks-more-accessible/">See the City’s example</a>.</p>
 <button id="scanPhoto">Check a photo on this device</button>
 <input hidden type="file" accept="image/jpeg,image/png,image/webp" id="scanFile">
 <div id="scanResult" role="status" class="stack" hidden></div>
 <button id="nearbyStreet">Search Street View</button>
 <h3>Search other sources</h3><div class="photoLinks"></div>
 <p>KartaView and Wikimedia Commons receive the pin location. External links open unfiltered searches using the pin or place name.</p>`);
  document.getElementById("where").textContent =
    p.title + " · " + p.lat.toFixed(5) + ", " + p.lon.toFixed(5);
  document.getElementById("nearbyStreet").onclick = openStreet;
  const links = document.querySelector(".photoLinks");
  for (const pair of linksFor(p)) links.append(external(...pair));
  const button = document.getElementById("scanPhoto"),
    input = document.getElementById("scanFile"),
    panel = document.getElementById("scanResult");
  button.onclick = () => input.click();
  input.onchange = async () => {
    const file = input.files[0];
    if (!file) return;
    input.value = "";
    panel.hidden = false;
    panel.textContent = "Checking on this device…";
    button.disabled = true;
    const url = URL.createObjectURL(file);
    try {
      const result = await inspectPhoto(url, true);
      panel.textContent = result
        ? "Possible corral · Inspect the highlighted area."
        : "No clear sign or panel pair detected.";
      if (result) panel.append(result);
    } catch {
      panel.textContent = "Could not check this photo. Try a JPEG or PNG.";
    } finally {
      URL.revokeObjectURL(url);
      button.disabled = false;
    }
  };
  searchPhotos(p, document.getElementById("matches"));
}

// Maps URLs accept heading clockwise from north. Aim at a low panel
// from near roof height, with room either side for GPS error.
export function datedViews(pin, views) {
  if (!Array.isArray(views)) return [];
  const seen = new Set();
  return views
    .filter(
      (v) =>
        typeof v?.id === "string" &&
        v.id.trim() &&
        Number.isFinite(v.lat) &&
        Number.isFinite(v.lon) &&
        typeof v.date === "string" &&
        /^\d{4}-\d{2}(-\d{2})?$/.test(v.date) &&
        captureDate(v.date),
    )
    .sort(
      (a, b) =>
        b.date.localeCompare(a.date) || distance(pin, a) - distance(pin, b),
    )
    .filter((v) => !seen.has(v.id) && seen.add(v.id));
}
function streetAngle(pin, camera) {
  const east =
    (pin.lon - camera.lon) * 111320 * Math.cos((pin.lat * Math.PI) / 180);
  const north = (pin.lat - camera.lat) * 111320;
  const meters = Math.hypot(east, north);
  // A viewpoint would allow Google to substitute an older panorama if the ID expires.
  const url = new URL("https://www.google.com/maps/@?api=1&map_action=pano");
  url.searchParams.set("pano", camera.id);
  if (meters > 1)
    url.searchParams.set(
      "heading",
      String(
        (Math.round((Math.atan2(east, north) * 180) / Math.PI) + 360) % 360,
      ),
    );
  url.searchParams.set(
    "pitch",
    String(-Math.round((Math.atan2(1.9, Math.max(meters, 4)) * 180) / Math.PI)),
  );
  url.searchParams.set("fov", meters > 18 ? "55" : "80");
  return url.href;
}
export function streetSearch(pin, show, add) {
  show(`<h2>Google Street View</h2>
 <strong id="streetPlace"></strong>
 <div id="streetResults" class="stack" aria-live="polite">Checking panorama availability…</div>
 <small>Only panoramas dated July 2024 or later are shown. Newest first.</small>
 <details id="streetManual"><summary>Check dates manually in Google Maps</summary>
 <p>Open the map pin, then choose Street View and “See more dates”. Google may have newer imagery than its default view.</p></details>
 <button id="checkStreet">Check a screenshot</button>
 <input hidden id="streetFile" type="file" accept="image/*">
 <div id="streetCheck" class="stack" role="status"></div>
 <small>Checks run on this device. Nothing is uploaded or marked visited.</small>
 <button class="primary" id="streetVisit">Add photos or visit</button>`);
  document.getElementById("streetPlace").textContent = [pin.title, pin.corner]
    .filter(Boolean)
    .join(" · ");
  const results = document.getElementById("streetResults");
  document
    .getElementById("streetManual")
    .append(
      external(
        "Open map pin",
        Object.fromEntries(linksFor(pin))["Google Maps"],
      ),
    );
  const file = document.getElementById("streetFile"),
    check = document.getElementById("checkStreet"),
    out = document.getElementById("streetCheck");
  check.onclick = () => file.click();
  file.onchange = async () => {
    const image = file.files[0];
    if (!image) return;
    file.value = "";
    const src = URL.createObjectURL(image);
    check.disabled = true;
    out.textContent = "Checking for corral signs and panels…";
    try {
      const match = await inspectPhoto(src, true);
      out.textContent = match
        ? "Possible corral · Check the highlighted area."
        : "No clear match. Try a closer view of the sign or artwork.";
      if (match) out.append(match);
    } catch {
      out.textContent = "Couldn’t read this image. Try a JPEG or PNG.";
    } finally {
      URL.revokeObjectURL(src);
      check.disabled = false;
    }
  };
  document.getElementById("streetVisit").onclick = add;
  lookupPanoramas(pin, results, document.getElementById("streetManual"));
}
import { root } from "./community.js";
async function lookupPanoramas(pin, results, manual) {
  try {
    const response = await fetch(
      root +
        "street-view?" +
        new URLSearchParams({ lat: pin.lat, lon: pin.lon }),
      {
        signal: AbortSignal.timeout(8500),
        credentials: "omit",
        cache: "no-store",
      },
    );
    if (!response.ok) throw Error();
    const data = await response.json();
    if (!results.isConnected) return;
    const views = datedViews(pin, data.views);
    if (!views.length) {
      manual.open = true;
      results.textContent =
        data.status === "ok"
          ? "No nearby panorama with a verified capture date since July 2024."
          : "Capture dates unavailable. No panorama opened.";
      return;
    }
    results.textContent =
      data.status === "partial" ? "Some angles could not be checked." : "";
    for (const [i, v] of views.entries()) {
      const month = new Date(
        v.date.slice(0, 7) + "-01T00:00:00Z",
      ).toLocaleDateString("en-CA", {
        year: "numeric",
        month: "long",
        timeZone: "UTC",
      });
      const link = external(
        (i === 0 ? "Open newest · " : "") +
          month +
          " · " +
          Math.round(distance(pin, v)) +
          " m from pin",
        streetAngle(pin, v),
      );
      results.append(link);
    }
  } catch {
    manual.open = true;
    results.textContent = "Capture dates unavailable. No panorama opened.";
  }
}
