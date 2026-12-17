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
    ggsradius: 300,
    ggslimit: 24,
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
    const metres = Math.round(distance(p, point));
    if (!src || !link || !author || !license || !(metres <= 300)) continue;
    results.push({
      src,
      link,
      metres,
      author,
      license,
      licenseUrl: safe(meta.LicenseUrl?.value, ["creativecommons.org"]),
      title: page.title.replace(/^File:/, "").replace(/\.[^.]+$/, ""),
      date: plain(meta.DateTimeOriginal?.value).match(/\b\d{4}\b/)?.[0],
    });
  }
  return results.sort((a, b) => a.metres - b.metres).slice(0, 6);
}
export async function street(p) {
  const params = new URLSearchParams({
    lat: p.lat,
    lng: p.lon,
    radius: 120,
    itemsPerPage: 40,
    orderBy: "id",
    orderDirection: "DESC",
  });
  const data = await load("https://api.kartaview.org/2.0/photo/?" + params);
  const shots = [];
  for (const v of data.result.data) {
    const src = safe(v.imageLthUrl, ["cdn.kartaview.org"]);
    const metres = Math.round(distance(p, { lat: +v.lat, lon: +v.lng }));
    if (
      !src ||
      !(metres <= 120) ||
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
      date: v.shotDate?.slice(0, 10),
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
export function imagery(p, show) {
  show(
    '<h2>Nearby photos</h2><strong id="where"></strong><p>These images may predate the artwork or show a different corner. Check the date and angle before visiting.</p><div class="photoLinks"></div><p>Photo searches use the selected pin. Social and image searches use the place name. Your walking origin stays private.</p><div id="matches" class="stack"></div>',
  );
  document.getElementById("where").textContent =
    p.title + " · " + p.lat.toFixed(5) + ", " + p.lon.toFixed(5);
  const links = document.querySelector(".photoLinks");
  for (const pair of linksFor(p)) links.append(external(...pair));
  for (const [name, search] of [
    ["KartaView · 120 m", street],
    ["Wikimedia Commons · 300 m", commons],
  ]) {
    const heading = document.createElement("h3"),
      body = document.createElement("div");
    heading.textContent = name;
    body.textContent = "Looking for nearby photos…";
    body.setAttribute("role", "status");
    document.getElementById("matches").append(heading, body);
    search(p)
      .then((rows) => {
        body.textContent = rows.length ? "" : "No nearby photos found here.";
        if (rows.length) body.className = "photoGrid";
        for (const item of rows) {
          const card = document.createElement("div"),
            link = external(item.title, item.link),
            image = new Image(),
            caption = document.createElement("p");
          image.alt = item.title;
          image.referrerPolicy = "no-referrer";
          image.onerror = () => {
            image.remove();
            link.textContent = "Open original ↗";
          };
          image.src = item.src;
          link.prepend(image);
          caption.textContent =
            [item.metres + " m", item.date, item.author]
              .filter(Boolean)
              .join(" · ") + " · ";
          caption.append(
            item.licenseUrl
              ? external(item.license, item.licenseUrl)
              : item.license,
          );
          card.append(link, caption);
          body.append(card);
        }
      })
      .catch(
        () =>
          (body.textContent = "Photo search unavailable. Try the links above."),
      );
  }
}
