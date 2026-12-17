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
      "Street View",
      "https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=" + coords,
    ],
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
export function imagery(p, show) {
  show(`<h2>Nearby photos</h2><strong id="where"></strong>
 <p>Only photos within 40 m, dated July 2024 or later, with a possible pair of framed artwork panels are shown.</p>
 <div id="matches" class="stack" role="status">Looking for nearby photos…</div>
 <p>Visual checks can mistake signs for panels or miss a corral. <a target="_blank" rel="noopener noreferrer" href="https://newsroom.calgary.ca/city-pilots-e-scooter-corrals-making-sidewalks-more-accessible/">See the City’s example</a>.</p>
 <button id="scanPhoto">Check a photo on this device</button>
 <input hidden type="file" accept="image/jpeg,image/png,image/webp" id="scanFile">
 <div id="scanResult" role="status" class="stack" hidden></div>
 <h3>Search other sources</h3><div class="photoLinks"></div>
 <p>KartaView and Wikimedia Commons receive the pin location. External links open unfiltered searches using the pin or place name.</p>`);
  document.getElementById("where").textContent =
    p.title + " · " + p.lat.toFixed(5) + ", " + p.lon.toFixed(5);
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
      const result = await inspectPhoto(url);
      panel.textContent = result
        ? "Possible corral · Inspect the highlighted area."
        : "No clear panel pair detected.";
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
