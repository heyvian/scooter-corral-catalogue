import { imagery, streetSearch } from "./imagery.js?v=f788e6e3c78b";
import { pilot, route } from "./pages.js?v=2fb310b33faa";
const pages = document.documentElement.hasAttribute("data-pages");
import { root, keyField, request, submit, manage } from "./community.js?v=132063a04582";
const field = !pages && new URLSearchParams(location.search).has("field");
const personal =
  pages || field || location.hostname.endsWith("--preview.chatgpt.site");
async function reloadShared() {
  catalog = await api("catalogue");
  await refresh();
  if (view === "log") log();
}
let refreshVersion = 0;
import {
  distance,
  needsPhoto,
  segmentDistance,
  photoOptions,
  rank,
  decode,
  sharedVisit,
  walkState,
  catalogueCards,
  coveredPilot,
  coveredListings,
} from "./core.js?v=b6965ad8f3fb";
const $ = (id) => document.getElementById(id),
  on = (id, fn) => ($(id).onclick = fn),
  icons = () => lucide.createIcons(),
  icon = (name) => '<i data-lucide="' + name + '"></i>',
  esc = (x) =>
    String(x ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;"),
  coord = (p) => [p.lat, p.lon],
  title = (p) => esc(p.title),
  area = (p) =>
    esc(
      [p.area?.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()), p.corner]
        .filter(Boolean)
        .join(" · "),
    ),
  dist = (n) =>
    n < 1000 ? Math.round(n) + " m" : (n / 1000).toFixed(1) + " km";
const dialog = document.querySelector("dialog");
function show(html) {
  $("modal").innerHTML = html;
  dialog.showModal();
  icons();
  dialog.scrollTop = 0;
}
on("close", () => {
  if ($("gps")) stopGPS();
  dialog.close();
});
let timer;
function toast(msg) {
  clearTimeout(timer);
  $("toast").textContent = msg;
  $("toast").hidden = false;
  timer = setTimeout(() => ($("toast").hidden = true), 4200);
}
async function api(path, body, key) {
  if (personal && path === "catalogue") {
    let rows;
    try {
      rows = await request("catalogue");
      if (!Array.isArray(rows)) throw Error("Unexpected catalogue response");
      $("stale")?.remove();
      if (pages && globalThis.caches)
        caches
          .open("scout-public")
          .then((c) =>
            c.put(
              root + "catalogue",
              Response.json({ rows, time: Date.now() }),
            ),
          )
          .catch(() => {});
    } catch (error) {
      if (!pages || !globalThis.caches) throw error;
      const saved = await (
        await caches.open("scout-public")
      ).match(root + "catalogue");
      if (!saved) throw error;
      const copy = await saved.json();
      rows = copy.rows;
      if (!$("stale"))
        $("nearest").insertAdjacentHTML(
          "afterend",
          '<div id="stale" role="status">Offline catalogue · saved ' +
            esc(new Date(copy.time).toLocaleString()) +
            " · photos may be unavailable</div>",
        );
    }
    catalogueReady = true;
    if (
      dialog.open &&
      $("pinChoices") &&
      !$("pinChoices").children.length &&
      rows.length
    ) {
      catalog = rows;
      choosePin();
    }
    const dates = new Map();
    for (const v of rows) {
      const range = dates.get(v.work) || [v.date, v.date];
      dates.set(v.work, [
        v.date < range[0] ? v.date : range[0],
        v.date > range[1] ? v.date : range[1],
      ]);
    }
    for (const v of rows) [v.firstSeen, v.lastSeen] = dates.get(v.work);
    return rows;
  }
  if (pages) {
    if (path === "feeds") return request("listings");
    if (path === "walk") return route(body);
    throw Error("Requires a catalogue server");
  }
  const r = await fetch("/" + path, {
    method: body ? "POST" : "GET",
    headers: {
      "Content-Type": "application/json",
      ...(key ? { Authorization: "Bearer " + key } : {}),
    },
    body: JSON.stringify(body),
  });
  if (!r.ok)
    throw Error(
      r.status === 401
        ? "Check curator key"
        : "Request failed (" + r.status + ")",
    );
  return r.json();
}
let preferredLayer = "Street";
function makeMap(id) {
  const m = L.map(id, { zoomControl: false, maxZoom: 21 }).setView(
    [51.043, -114.075],
    14,
  );
  const layers = {
    Street: L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxNativeZoom: 19,
      maxZoom: 21,
      attribution:
        '© <a href="https://openstreetmap.org/copyright">OpenStreetMap</a>',
    }),
    Satellite: L.tileLayer(
      "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
      {
        maxNativeZoom: 19,
        maxZoom: 21,
        attribution:
          '<a href="https://www.arcgis.com/home/item.html?id=10df2279f9684e4a9f6a7f08febac2a9" target="_blank" rel="noopener">Esri</a>, Vantor, Earthstar Geographics &amp; GIS User Community',
      },
    ),
  };
  const control = L.control({ position: "topright" });
  const bar = L.DomUtil.create("div", "baseSwitch");
  bar.setAttribute("role", "group");
  bar.setAttribute("aria-label", "Map view");
  L.DomEvent.disableClickPropagation(bar);
  L.DomEvent.disableScrollPropagation(bar);
  control.onAdd = () => bar;
  control.addTo(m);
  function choose(name) {
    for (const [label, layer] of Object.entries(layers)) {
      if (label !== name && m.hasLayer(layer)) m.removeLayer(layer);
    }
    m.getContainer().classList.toggle("satellite", name === "Satellite");
    for (const b of bar.children)
      b.setAttribute("aria-pressed", String(b.textContent === name));
    layers[name].addTo(m);
  }
  for (const label of Object.keys(layers)) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = label;
    b.onclick = () => {
      preferredLayer = label;
      choose(label);
    };
    bar.append(b);
  }
  layers.Satellite.on("load", () => {
    if (!m.hasLayer(layers.Satellite)) return;
    const tiles = layers.Satellite.getContainer()?.querySelectorAll("img");
    if (
      tiles?.length &&
      Array.from(tiles).every((t) => t.complete && !t.naturalWidth)
    ) {
      preferredLayer = "Street";
      choose("Street");
      toast("Satellite imagery unavailable. Showing streets.");
    }
  });
  choose(preferredLayer);
  return m;
}
const map = makeMap("map"),
  layer = L.layerGroup().addTo(map);
new ResizeObserver(() => map.invalidateSize()).observe($("map"));
let feeds = [],
  pins = [],
  catalog = [],
  deviceOnly = false,
  catalogueReady = false,
  filter = "all",
  central = false,
  priority = pages,
  target,
  origin,
  gps,
  line,
  here,
  ordered,
  mode,
  seq = 0,
  view = "explore",
  lastRoute,
  steps = [],
  path = [],
  stepIndex = 0;
// Keep only opaque stop keys in private progress. Never save a GPS trail.
async function stopKey(p) {
  if (!crypto.subtle) return p.id;
  const hash = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(p.provider + ":" + p.station_id),
  );
  return Array.from(new Uint8Array(hash), (x) =>
    x.toString(16).padStart(2, "0"),
  ).join("");
}
const progress = JSON.parse(
    localStorage.corralScoutProgress ||
      (!pages && localStorage.progress) ||
      "{}",
  ),
  stateFor = (p) => walkState(p, progress, deviceOnly || !personal),
  visited = (p) =>
    ["visited", "missed", "no art", "removed"].includes(stateFor(p)),
  eligible = (p) => !visited(p) && progress[p.id] !== "skip";
const save = () =>
  (localStorage.corralScoutProgress = JSON.stringify(progress));
function marker(m, p, click) {
  const pin = L.divIcon({
    className: "",
    html:
      '<div class="pin ' +
      (stateFor(p) === "missed" ? "missed " : visited(p) ? "v " : "") +
      (p.id === target?.id ? "focus" : "") +
      '"></div>',
    iconSize: [30, 30],
    iconAnchor: [15, 34],
  });
  L.marker(coord(p), {
    icon: pin,
    title: p.title,
    alt: p.title,
    riseOnHover: true,
    zIndexOffset: target?.id === p.id ? 1000 : 0,
  })
    .addTo(m)
    .on("click", () => (mode ? place(p) : click()));
}
function evidence(p) {
  if (stateFor(p) === "missed") return "Couldn’t find";
  if (progress[p.id] === "no art") return "No artwork";
  if (progress[p.id] === "visited") return "Visited";
  if (personal && sharedVisit(p) && visited(p)) return "Visited · " + p.status;
  if (p.source === "remote") return "Remote reference · Needs photos";
  if (p.status) return p.status === "Suspected corral" ? "Suspected" : p.status;
  if (p.provider) return "Listed";
  if (p.pilot || p.manual || p.lead) return "Suspected";
  return "Recorded";
}
function drawStops(items) {
  layer.clearLayers();
  const groups = [];
  for (const p of items) {
    const point = map.latLngToLayerPoint(coord(p));
    const existing = groups.find(
      (g) =>
        g.point.distanceTo(point) < 33 &&
        p.id !== target?.id &&
        g.stops[0].id !== target?.id,
    );
    if (existing) existing.stops.push(p);
    else groups.push({ point, stops: [p] });
  }
  for (const { stops } of groups) {
    const first = stops[0];
    if (stops.length === 1) {
      marker(layer, first, () => select(first));
      continue;
    }
    const label = stops.length + " stops. Zoom in to explore.";
    const icon = L.divIcon({
      className: "cluster" + (stops.every(visited) ? " complete" : ""),
      html: String(stops.length),
      iconSize: [34, 34],
    });
    L.marker(coord(first), { icon, title: label, alt: label })
      .addTo(layer)
      .on("click", () => {
        if (mode) return place(first);
        if (map.getZoom() < 19)
          return map.fitBounds(stops.map(coord), {
            maxZoom: 19,
            padding: [48, 48],
          });
        show(
          "<h2>Choose a stop</h2>" +
            stops
              .map(
                (p, i) =>
                  '<button data-stop="' +
                  i +
                  '">' +
                  title(p) +
                  " · " +
                  area(p) +
                  "</button>",
              )
              .join(""),
        );
        $("modal")
          .querySelectorAll("[data-stop]")
          .forEach(
            (b) =>
              (b.onclick = () => {
                dialog.close();
                select(stops[b.dataset.stop]);
              }),
          );
      });
  }
}
function checkSelectedPin() {
  const button = $("returnToPin");
  if (!button || !target || view !== "explore") return;
  const point = map.latLngToContainerPoint(coord(target));
  const size = map.getSize();
  const top =
    $("detail").getBoundingClientRect().top -
    $("map").getBoundingClientRect().top;
  button.hidden =
    point.x >= 0 &&
    point.x <= size.x &&
    point.y >= 0 &&
    point.y <= Math.min(size.y, top > 0 ? top : size.y);
}
map.on("moveend resize", checkSelectedPin);
map.on("zoomend", () => drawStops(visible()));
function filtered() {
  return pins.filter(
    (p) =>
      (!central || p.central) &&
      [p.title, p.area, p.corner, evidence(p)]
        .join(" ")
        .toLowerCase()
        .includes($("search").value.trim().toLowerCase()),
  );
}
function visible() {
  return filtered().filter(
    (p) =>
      filter === "all" ||
      (filter === "missing"
        ? stateFor(p) === "missed"
        : visited(p) === (filter === "done")),
  );
}
function render() {
  let items = visible();
  if (ordered)
    items.sort(
      (a, b) =>
        (ordered.findIndex((p) => p.id === a.id) + 1 || Infinity) -
        (ordered.findIndex((p) => p.id === b.id) + 1 || Infinity),
    );
  drawStops(items);
  $("count").textContent =
    items.length +
    (pages ? " location" : " stop") +
    (items.length === 1 ? "" : "s");
  $("list").innerHTML =
    items
      .map((p, i) => {
        const d = ordered?.find((x) => x.id === p.id);
        return (
          '<button class="stop ' +
          (visited(p) ? "visited" : "") +
          '" data-i="' +
          i +
          '"><span class="badge">' +
          icon(
            stateFor(p) === "missed"
              ? "circle-help"
              : visited(p)
                ? "check"
                : "map-pin",
          ) +
          "</span><span><strong>" +
          title(p) +
          '</strong><span class="muted">' +
          [area(p), esc(evidence(p))].filter(Boolean).join(" · ") +
          (["skip", "revisit"].includes(progress[p.id])
            ? " · " + progress[p.id]
            : "") +
          (d
            ? " · " +
              dist(d.metres ?? d.line) +
              (d.metres == null ? " direct" : " walk")
            : "") +
          "</span></span>" +
          icon("chevron-right") +
          "</button>"
        );
      })
      .join("") || "<p>No matching stops. Adjust filters or add a corral.</p>";
  $("list")
    .querySelectorAll("button")
    .forEach((btn) => (btn.onclick = () => select(items[btn.dataset.i])));
  const warn = !navigator.onLine || feeds.some((f) => f.error || f.stale);
  $("source").classList.toggle("warn", warn);
  $("source").textContent = !navigator.onLine
    ? "Offline"
    : warn
      ? "Check feeds"
      : feeds.length
        ? feeds.map((f) => f.provider).join(" + ") + " · Live"
        : pages
          ? "City data"
          : "Catalogue";
  for (const k of ["all", "new", "done", "missing"])
    $(k).classList.toggle("selected", k === filter);
  $("filters").classList.toggle("selected", central || priority || deviceOnly);
  if (personal) {
    $("legend").lastElementChild.lastChild.textContent = deviceOnly
      ? "My visits"
      : "Visited";
    if (!catalogueReady && !items.length)
      $("count").textContent = "Shared visits unavailable";
  }
  icons();
}
function fit() {
  const points = visible();
  if (points.length)
    map.fitBounds(points.map(coord), { padding: [40, 45], maxZoom: 16 });
}
async function refresh() {
  const version = ++refreshVersion;
  try {
    const next = await api("feeds");
    if (version !== refreshVersion) return;
    feeds = next;
  } catch {
    if (version !== refreshVersion) return;
    feeds = feeds.map((f) => ({ ...f, error: "Offline" }));
  }
  feeds.forEach((f) => {
    if (f.updated * 1000 < Date.now() - 600000) f.pins = [];
  });
  const live = feeds.flatMap((f) => f.pins);
  await Promise.all(
    live.map(async (p) => {
      if (p.station_id) p.id = await stopKey(p);
    }),
  );
  if (pages) {
    $("pilotNote").firstChild.textContent = live.length
      ? live.length +
        " operator listings · " +
        (feeds.some((f) => f.error || f.stale) ? "Check feeds" : "Calgary")
      : "No live pins · community + pilot";
    $("fieldLink").hidden =
      live.length > 0 && !feeds.some((f) => f.error || f.stale);
  }
  if (pages && !live.length) {
    try {
      live.push(...(await pilot()));
    } catch {
      $("pilotNote").firstChild.textContent = "Pilot locations unavailable.";
    }
  }
  if (version !== refreshVersion) return;
  if (personal) {
    const leads = JSON.parse(localStorage.scoutLeads || "[]");
    live.push(...leads);
  }
  const initial =
    (!pins.length ||
      (pages &&
        live.some((p) => p.provider) &&
        !pins.some((p) => p.provider))) &&
    !target &&
    !origin;
  pins = [...live];
  const sites = new Map();
  for (const v of catalog)
    if (!sites.has(v.site))
      sites.set(v.site, {
        ...v,
        id: v.site,
        central: /beltline/i.test(v.area) || /^17 ave/i.test(v.title),
      });
  for (const p of pins) {
    const site = sites.get(p.id);
    if (site && p.provider)
      Object.assign(site, {
        provider: p.provider,
        station_id: p.station_id,
        name: p.name,
        capacity: p.capacity,
        central: p.central,
      });
  }
  const places = [...sites.values()];
  const overlaps = personal ? coveredListings(pins, places) : new Set();
  if (pages && feeds.some((f) => f.pins.length)) {
    const listed = pins.filter((p) => p.provider);
    const covered = listed.filter(
      (p) => sites.has(p.id) || overlaps.has(p.id),
    ).length;
    $("pilotNote").firstChild.textContent =
      listed.length -
      covered +
      " listed · " +
      places.length +
      " community" +
      (covered ? " · " + covered + " overlaps grouped" : "");
  }
  pins = pins.filter(
    (p) =>
      !overlaps.has(p.id) &&
      !sites.has(p.id) &&
      (!personal || !coveredPilot(p, places)),
  );
  pins.push(...sites.values());
  showScoutResults();
  pins.sort((a, b) => a.title.localeCompare(b.title, "en", { numeric: true }));
  if (target?.provider) {
    const latest = pins.find((p) => p.id === target.id);
    if (!latest) clearTarget();
    else if (distance(target, latest) > 20)
      toast("Operator pin moved. Check the position before recording.");
    else target = latest;
  }
  if (ordered) ordered = ordered.filter((o) => pins.some((p) => p.id === o.id));
  render();
  if (initial && pins.length) fit();
  if (field) {
    const listed = feeds.reduce((sum, f) => sum + f.pins.length, 0);
    $("fieldNote").textContent =
      feeds.some((f) => f.error || f.stale) || !feeds.length
        ? listed + " listings · Check feeds for availability."
        : listed + " operator listings across Calgary. Verify each on foot.";
  }
}
on("source", () =>
  pages && !feeds.length
    ? show(
        '<h2>Location sources</h2><p>Unverified intersections come from <a href="https://data.calgary.ca/d/qr97-4jvx" target="_blank" rel="noopener">City of Calgary Traffic Signals</a> along the <a href="https://newsroom.calgary.ca/city-pilots-e-scooter-corrals-making-sidewalks-more-accessible/" target="_blank" rel="noopener">17 Avenue pilot area</a>. Each pin marks an intersection to explore. Published observations and photos are shared. Only drafts and personal progress stay on this device.</p>',
      )
    : show(
        "<h2>Data sources</h2><p>Operator pins are candidates. Confirm each corral and its art on site.</p>" +
          feeds
            .map(
              (f) =>
                "<strong>" +
                f.provider +
                " · " +
                f.pins.length +
                " candidates</strong><p>" +
                esc(f.error || "") +
                (f.stale ? " Stale · " : "") +
                (f.updated
                  ? "Updated " +
                    new Date(f.updated * 1000).toLocaleString() +
                    " · " +
                    esc(f.flagged) +
                    " flagged"
                  : "") +
                "</p>",
            )
            .join("") +
          "<p>Independent observations are reviewed before publication. Walking routes use Valhalla and OpenStreetMap.</p>",
      ),
);
function change() {
  ordered = null;
  render();
  if (target && origin) nearest();
  else {
    clearTarget();
    fit();
  }
}
for (const k of ["all", "new", "done", "missing"])
  on(k, () => {
    filter = k;
    change();
  });
$("search").oninput = () => {
  clearTarget();
  render();
  fit();
};
on("filters", () => {
  show(
    '<h2>Filters</h2><label><span><input type="checkbox" id="central"> Beltline and 17 Ave only</span></label><label><span><input type="checkbox" id="priority"> Find undocumented corrals first</span></label><button class="primary" id="apply">Apply filters</button>',
  );
  if (personal) {
    $("apply").insertAdjacentHTML(
      "beforebegin",
      '<label><span><input type="checkbox" id="deviceOnly"> Count only my visits on this device</span></label><p>By default, green pins include visits shared by everyone. Revisit puts a stop back on your walk.</p>',
    );
    $("deviceOnly").checked = deviceOnly;
    if (pages) {
      $("deviceOnly").onchange = () => {
        if ($("deviceOnly").checked) $("priority").checked = false;
      };
      $("priority").onchange = () => {
        if ($("priority").checked) $("deviceOnly").checked = false;
      };
    }
  }
  if (pages)
    $("priority").nextSibling.textContent =
      " Needs photos walk · include remote-only, missing or year-old photos. Turn off for nearest unvisited.";
  $("central").checked = central;
  $("priority").checked = priority;
  on("apply", () => {
    central = $("central").checked;
    priority = $("priority").checked;
    if (personal) deviceOnly = $("deviceOnly").checked;
    if (pages && deviceOnly) priority = false;
    dialog.close();
    change();
  });
});
on("fit", fit);
on("plus", () => map.zoomIn());
on("minus", () => map.zoomOut());
function originDialog() {
  show(
    '<h2>Choose a starting point</h2><p>Walking routes share your starting point and destination coordinates with the Valhalla routing service. Your movement history stays off our server.</p><button id="gps" class="primary">Use my location</button><button id="manual">Place on map</button><form id="coordinates"><div class="tools"><input required name="lat" aria-label="Latitude" placeholder="Latitude"><input required name="lon" aria-label="Longitude" placeholder="Longitude"></div><button>Use coordinates</button></form><p id="denied"></p>',
  );
  on("manual", () => {
    stopGPS();
    dialog.close();
    pick("origin");
  });
  $("coordinates").onsubmit = (e) => {
    e.preventDefault();
    let p = { lat: +e.target.lat.value, lon: +e.target.lon.value };
    if (!within(p))
      return ($("denied").textContent = "Enter Calgary coordinates.");
    dialog.close();
    setOrigin(p);
  };
  on("gps", () => {
    if (!navigator.geolocation)
      return ($("denied").textContent =
        "GPS unavailable. Place a point manually.");
    $("gps").textContent = "Locating…";
    stopGPS();
    gps = navigator.geolocation.watchPosition(
      ({ coords: c }) => {
        const p = { lat: c.latitude, lon: c.longitude };
        if (!within(p)) {
          stopGPS();
          if ($("denied"))
            $("denied").textContent =
              "Outside Calgary. Place a point manually.";
          else toast("Outside Calgary");
          return;
        }
        const first = !!$("gps") && dialog.open;
        if (first) dialog.close();
        setOrigin(p, c.accuracy, first);
      },
      () => {
        stopGPS();
        if ($("denied")) {
          $("denied").textContent =
            "Location unavailable. Place a point manually.";
          $("gps").textContent = "Try GPS again";
        }
      },
      { enableHighAccuracy: true, timeout: 12000 },
    );
  });
}
const within = (p) =>
  p.lat > 50.7 && p.lat < 51.4 && p.lon > -114.5 && p.lon < -113.7;
function stopGPS() {
  if (gps != null) navigator.geolocation.clearWatch(gps);
  gps = null;
}
function setOrigin(p, accuracy, first = true) {
  if (accuracy == null) stopGPS();
  origin = p;
  here?.remove();
  here = L.circleMarker(coord(p), {
    radius: 9,
    color: "white",
    fillColor: "#1478ef",
    fillOpacity: 1,
  }).addTo(map);
  $("message").textContent = accuracy
    ? "GPS accuracy ±" + Math.round(accuracy) + " m"
    : "Manual starting point";
  if ($("accuracy"))
    $("accuracy").textContent = accuracy
      ? " · ±" + Math.round(accuracy) + " m"
      : "";
  const end = document.createElement("button");
  end.textContent = "End navigation";
  end.onclick = forgetOrigin;
  $("message").append(end);
  if (first) return target ? select(target) : nearest();
  if (!target || !path.length) return;
  let index = 0,
    min = Infinity;
  path.forEach(([lat, lon], i) => {
    const d = segmentDistance(p, [lat, lon], path[i + 1] || [lat, lon]);
    if (d < min) {
      min = d;
      index = i;
    }
  });
  if (min > 60 && Date.now() - lastRoute > 20000) return select(target);
  const current = steps.findIndex((s) => s.end_shape_index > index);
  if ($("turn") && current !== stepIndex) {
    stepIndex = current;
    $("turn").textContent = steps[current]?.instruction || "At destination";
  }
}
on("locate", originDialog);
function forgetOrigin() {
  stopGPS();
  origin = null;
  here?.remove();
  ordered = null;
  clearTarget();
  $("message").textContent = "";
  render();
}
function pick(kind) {
  mode = kind;
  $("pinmode").hidden = false;
  $("pinmode").innerHTML =
    '<div class="row">Tap the map to set ' +
    (kind === "origin" ? "your start" : "the corral") +
    '<button id="cancel">Cancel</button></div>';
  on("cancel", () => {
    mode = null;
    $("pinmode").hidden = true;
  });
}
function place({ lat, lon }) {
  if (!within({ lat, lon })) return toast("Choose a location in Calgary");
  const kind = mode;
  $("cancel").click();
  if (kind === "origin") setOrigin({ lat, lon });
  else if (personal)
    select({
      id: crypto.randomUUID(),
      lat,
      lon,
      title: "Map location",
      area: "Calgary",
      manual: true,
    });
  else capture({ id: crypto.randomUUID(), lat, lon });
}
map.on("click", (e) => {
  if (mode) place({ lat: e.latlng.lat, lon: e.latlng.lng });
  else if (!target && within({ lat: e.latlng.lat, lon: e.latlng.lng }))
    select({
      id: crypto.randomUUID(),
      title: "Map location",
      area: "Calgary",
      lat: e.latlng.lat,
      lon: e.latlng.lng,
      manual: true,
    });
});
if (personal && $("mapMove")) {
  $("mapMove").hidden = false;
  on("mapMove", choosePin);
}
on("add", () => {
  clearTarget();
  pick("site");
});
const walk = (a, items) =>
  api("walk", {
    origin: { lat: a.lat, lon: a.lon },
    targets: items.map(({ lat, lon }) => ({ lat, lon })),
  });
const finishedToday = new Set();
async function nearest() {
  if (!origin) return originDialog();
  clearTarget();
  const token = ++seq;
  const items = filtered().filter((p) =>
    priority && pages
      ? progress[p.id] === "revisit" ||
        (!finishedToday.has(p.id) &&
          !["skip", "missed", "removed", "no art"].includes(progress[p.id]) &&
          needsPhoto(p, catalog))
      : eligible(p),
  );
  if (!items.length) {
    forgetOrigin();
    $("message").textContent =
      pages && priority
        ? "No more photo stops here. Change filters or choose Revisit."
        : "No unvisited stops left here. Choose Revisit at a stop or change filters.";
    return;
  }
  $("nearest").textContent = "Comparing walks…";
  const results = await rank(origin, items, walk);
  if (token !== seq) return;
  $("nearest").innerHTML = walkLabel();
  ordered =
    priority && !pages
      ? results.sort((a, b) => Number(!!a.site) - Number(!!b.site))
      : results;
  if (!ordered.length)
    return toast("No reachable stops from this starting point.");
  if (ordered.some((x) => x.metres == null) && ordered[0].metres != null)
    toast("Some routes unavailable. Showing the shortest confirmed walk.");
  filter = "all";
  select(ordered[0], ordered[0].metres == null);
}
function walkLabel() {
  return (
    icon("navigation") +
    (pages && priority
      ? "Find nearest needing photos"
      : "Find nearest unvisited")
  );
}
if (pages) $("nearest").innerHTML = walkLabel();
on("nearest", nearest);
function clearTarget() {
  seq++;
  target = null;
  line?.remove();
  path = [];
  $("detail").hidden = true;
  $("nearest").innerHTML = walkLabel();
  map.invalidateSize();
}
function saveLead(p) {
  capture({ ...p, observation: "Suspected corral" });
}
async function missed(p) {
  const btn = $("miss");
  btn.disabled = true;
  try {
    await db("put", {
      id: crypto.randomUUID(),
      ref: p.id,
      state: "private",
      status: "Couldn’t find corral",
      date: new Date().toLocaleDateString("sv-SE"),
    });
  } catch {
    btn.disabled = false;
    return toast("Could not save. Check device storage.");
  }
  progressFor(p, "missed");
  toast("Saved in Field log · Pin kept for a revisit");
}
function progressFor(p, state) {
  if (pages) finishedToday.add(p.id);
  const old = progress[p.id];
  progress[p.id] = state;
  localStorage.corralScoutUndo = JSON.stringify([p.id, old]);
  save();
  clearTarget();
  render();
  if (origin) nearest();
}
async function select(p, fallback = false) {
  clearTarget();
  target = p;
  const token = ++seq;
  $("detail").hidden = false;
  $("detail").innerHTML =
    '<div class="row"><strong>' +
    evidence(p) +
    " · " +
    area(p) +
    '<span id="accuracy"></span></strong><button id="dismiss" aria-label="Close stop">' +
    icon("x") +
    "</button></div><h2>" +
    title(p) +
    '</h2><div class="stopActions"><button id="imagery">' +
    icon("images") +
    'Nearby photos</button><div id="directions">' +
    (origin
      ? "Finding walking route…"
      : '<button id="start">Get walking directions</button>') +
    '</div></div><button class="primary" id="record">' +
    icon("camera") +
    'Record visit</button><button id="miss">Couldn’t find corral</button><div class="row"><button id="skip">Skip</button><button id="revisit">Revisit</button><button id="other">Alternatives</button></div>';
  if (gps != null)
    $("accuracy").textContent =
      " · " + $("message").firstChild.textContent.replace("GPS accuracy ", "");
  $("detail").scrollTop = 0;
  on("dismiss", () => {
    clearTarget();
    render();
  });
  $("detail")
    .querySelector("h2")
    .insertAdjacentHTML("afterend", '<div id="stopCheck"></div>');
  showStopCheck();
  const openStreet = () =>
    streetSearch(p, show, () => capture({ ...p, reference: true }));
  on("imagery", () => imagery(p, show, openStreet));
  $("detail")
    .querySelector(".stopActions")
    .insertAdjacentHTML(
      "beforebegin",
      '<button id="streetView">' +
        icon("scan-eye") +
        "Search Street View</button>",
    );
  on("streetView", openStreet);
  if (origin) $("directions").style.flexBasis = "100%";
  if (personal) $("record").innerHTML = icon("camera") + "Add photos or visit";
  on("record", () => capture(p));
  if (personal && p.site) {
    $("detail")
      .querySelector("h2")
      .insertAdjacentHTML(
        "afterend",
        '<button class="moveAction" id="moveStop">Move pin</button><button id="history">View shared visits</button>',
      );
    $("moveStop").insertAdjacentHTML("afterbegin", icon("move"));
    on("moveStop", () => movePin(p));
    on("history", () => openEntry(p, true));
  }
  if (personal && p.manual) {
    $("miss").textContent = "Save suspected corral";
    on("miss", () => saveLead(p));
  } else
    on("miss", () =>
      personal ? capture({ ...p, observation: statuses[2] }) : missed(p),
    );
  on("skip", () => progressFor(p, "skip"));
  on("revisit", () => {
    progress[p.id] = "revisit";
    save();
    render();
    toast("Marked for revisit");
  });
  on("other", () => {
    clearTarget();
    render();
    $("side").scrollTop = $("list").offsetTop - 100;
    $("list").scrollTop = 0;
  });
  render();
  map.invalidateSize();
  const frame = (pts) =>
    map.fitBounds(pts, {
      paddingTopLeft: [35, 50],
      paddingBottomRight: [
        50,
        innerWidth <= 760
          ? Math.min(innerHeight * 0.46, map.getSize().y * 0.6)
          : 55,
      ],
      maxZoom: 17,
      animate: false,
    });
  $("detail")
    .querySelector("h2")
    .insertAdjacentHTML(
      "afterend",
      '<button hidden id="returnToPin">Selected pin off screen · Show pin</button>',
    );
  on("returnToPin", () => frame([coord(p)]));
  frame([coord(p)]);
  checkSelectedPin();
  if (p.provider) {
    const info = document.createElement("details");
    info.innerHTML =
      "<summary>" +
      esc(p.provider) +
      " candidate</summary><p>" +
      esc(p.name) +
      " · " +
      (p.capacity == null
        ? "Capacity unknown"
        : "Capacity " + esc(p.capacity)) +
      "</p>";
    $("detail").append(info);
  }
  if (!origin) return on("start", originDialog);
  try {
    const trip = await walk(origin, [p]);
    if (seq !== token) return;
    const leg = trip.legs[0];
    path = decode(leg.shape);
    steps = leg.maneuvers;
    stepIndex = 0;
    lastRoute = Date.now();
    line = L.polyline(path, { color: "#145fcb", weight: 6 }).addTo(map);
    frame(path);
    $("directions").innerHTML =
      "<strong>" +
      dist(trip.summary.length * 1000) +
      " walk · " +
      Math.ceil(trip.summary.time / 60) +
      ' min</strong><p id="turn">' +
      esc(steps[0].instruction) +
      "</p><details><summary>All directions</summary><ol>" +
      steps.map((s) => "<li>" + esc(s.instruction) + "</li>").join("") +
      "</ol></details>";
  } catch {
    if (seq === token) {
      frame([coord(origin), coord(p)]);
      $("directions").textContent =
        dist(distance(p, origin)) +
        " straight-line estimate · Walking route unavailable";
    }
  }
}
const store = new Promise((resolve, reject) => {
  const req = indexedDB.open(
    field ? "scout-personal" : pages ? "corral-scout-pages" : "scout",
    1,
  );
  req.onupgradeneeded = () =>
    req.result.createObjectStore("entries", { keyPath: "id" });
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});
async function db(method, ...args) {
  const s = (await store).transaction("entries", "readwrite"),
    r = s.objectStore("entries")[method](...args);
  return new Promise((ok, fail) => {
    s.oncomplete = () => ok(r.result);
    s.onabort = () => fail(s.error);
  });
}
const input = (name, label, value = "", extra = "") =>
  "<label>" +
  label +
  '<input name="' +
  name +
  '" value="' +
  esc(value) +
  '" ' +
  extra +
  "></label>";
const statuses = [
  "Artwork present",
  "No artwork",
  "Couldn’t find corral",
  "Removed or relocated",
];
async function compress(file, inspect) {
  const img = await createImageBitmap(file),
    scale = Math.min(1, 2200 / Math.max(img.width, img.height)),
    canvas = document.createElement("canvas");
  canvas.width = img.width * scale;
  canvas.height = img.height * scale;
  canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
  try {
    if (inspect) await inspect(canvas, img);
  } finally {
    img.close();
  }
  return canvas.toDataURL("image/jpeg", 0.86).split(",")[1];
}
async function capture(p, draft) {
  const d = draft ||
    (await db("getAll")).find((x) => x.ref === p.id && x.state === "draft") || {
      id: crypto.randomUUID(),
      ref: p.id,
      source: p.reference ? "remote" : "field",
      site: p.site || (p.lead || p.manual || p.provider || p.pilot ? p.id : ""),
      status: p.observation || statuses[0],
      work: p.work || "",
      state: "draft",
      photos: [],
      lat: p.lat,
      lon: p.lon,
      title:
        p.site || p.lead || p.pilot
          ? p.title
          : p.provider
            ? [p.title, p.corner].filter(Boolean).join(" · ")
            : "",
      area: p.site || p.lead ? p.area : "",
      date: new Date().toLocaleDateString("sv-SE"),
    };
  show(
    '<h2>Record visit</h2><p>Enter the street and confirm the actual site position from your own observation. Only the site location is published.</p><form id="visit"><label>Observation<select name="status">' +
      (personal ? [...statuses, "Suspected corral"] : statuses)
        .map(
          (s) =>
            "<option " +
            (s === d.status ? "selected" : "") +
            ">" +
            s +
            "</option>",
        )
        .join("") +
      '</select></label><div class="row"><button type="button" id="camera">' +
      icon("camera") +
      'Camera</button><button type="button" id="upload">' +
      icon("images") +
      'Gallery</button></div><input type="file" accept="image/*" capture="environment" hidden id="snap"><input type="file" accept="image/*" multiple hidden id="files"><div id="previews" class="stack"></div>' +
      (personal
        ? '<div class="row"><button type="button" id="original">Choose original file</button><button type="button" id="qrOnly">Scan QR close-up</button></div><input type="file" hidden multiple id="originalFiles"><input type="file" hidden accept="image/*" capture="environment" id="qrInput"><p id="qrResult" role="status"></p><div id="checks" aria-live="polite"></div>' +
          keyField() +
          "<details><summary>Optional details &amp; coordinates</summary>"
        : "") +
      input("description", "Describe the images or panels", d.description) +
      input("title", "Street and corner", d.title, "required") +
      input("area", "Neighbourhood", d.area) +
      '<div class="tools">' +
      input(
        "lat",
        "Site latitude",
        d.lat,
        'required type="number" step="any"',
      ) +
      input("lon", "Longitude", d.lon, 'required type="number" step="any"') +
      "</div>" +
      input("date", "Observed on", d.date, 'type="date" required') +
      input("artist", "Artist or signature (for review)", d.artist) +
      input("credit", "Photo credit (blank for anonymous)", d.credit) +
      (personal
        ? '</details><p>Photo submissions need a key. Reports without photos go to review. Confirm the pin and permission to publish. Avoid faces and readable plates. Trusted keys publish immediately.</p><p id="saveState"></p><button class="primary" id="submit">Submit visit</button></form>'
        : input("notes", "Private notes for curator", d.notes) +
          '<label><span><input required type="checkbox" name="consent"> I confirm this location and have permission to share these photos.</span></label><p id="saveState">Drafts stay on this device.</p><button class="primary" id="submit">Save visit</button></form>'),
  );
  if (personal) {
    $("modal").querySelector("p").textContent =
      "Add up to six photos. For GPS, choose the original camera file from Files. Some galleries remove location. QR close-ups are scanned without attaching them.";
    $("visit").elements.title.required = false;
    $("visit").elements.title.parentElement.firstChild.textContent =
      "Street or title (optional)";
    $("visit").elements.artist.parentElement.firstChild.textContent =
      "Artist (unverified)";
  }
  editing = d.id;
  dialog.addEventListener(
    "close",
    () => {
      editing = null;
    },
    { once: true },
  );
  const form = $("visit");
  const work = d.work;
  if (personal) {
    form.insertAdjacentHTML(
      "afterbegin",
      '<label><span><input type="checkbox" id="remote"> Remote reference only · no field visit</span></label>' +
        (work
          ? '<label><span><input type="checkbox" id="newWork"> New artwork at this location</span></label>'
          : ""),
    );
    $("remote").checked = d.source === "remote";
  }
  if (personal && p.provider && !p.site) {
    $("modal").querySelector("h2").textContent =
      p.title + (p.corner ? " · " + p.corner : "");
  }
  async function persist() {
    if (personal) {
      d.source = $("remote").checked ? "remote" : "field";
      d.work = $("newWork")?.checked ? "" : work;
    }
    Object.assign(d, Object.fromEntries(new FormData(form)), {
      lat: +form.lat.value,
      lon: +form.lon.value,
      consent: personal || form.consent.checked,
    });
    try {
      await db("put", d);
      if (form.isConnected)
        $("saveState").textContent = "Draft saved on device";
      return true;
    } catch {
      if (form.isConnected)
        $("saveState").textContent = "Storage full. Keep this form open.";
      return false;
    }
  }
  form.oninput = persist;
  function previews() {
    if (personal) {
      $("accessKey").required = !!d.photos.length;
      $("accessKey").parentElement.hidden = !d.photos.length;
      $("submit").textContent = d.photos.length
        ? "Submit visit"
        : "Submit report for review";
    }
    form.description.required = !personal && !!d.photos.length;
    $("previews").innerHTML = d.photos
      .map(
        (x, i) =>
          '<img alt="Panel ' +
          (i + 1) +
          '" src="data:image/jpeg;base64,' +
          x +
          '"><button type="button">Remove photo ' +
          (i + 1) +
          "</button>",
      )
      .join("");
    $("previews")
      .querySelectorAll("button")
      .forEach(
        (btn, i) =>
          (btn.onclick = () => {
            d.photos.splice(i, 1);
            if (personal) $("checks").children[i]?.remove();
            previews();
            persist();
          }),
      );
  }
  previews();
  if (personal) {
    on("qrOnly", () => $("qrInput").click());
    $("qrInput").onchange = async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const result = $("qrResult");
      result.textContent = "Scanning QR…";
      $("submit").disabled = true;
      try {
        await compress(file, async (canvas, img) => {
          const g = await (await import("./scan.js?v=97894a133213")).scan(file, canvas, img);
          result.textContent = g.artist
            ? "QR artist suggestion: " + g.artist
            : g.qr
              ? "QR found without artist details."
              : "No readable QR. Fill the frame with the code and its border.";
          if (g.artist && !form.artist.value) {
            form.artist.value = g.artist;
            form.querySelector("details").open = true;
            await persist();
          }
        });
      } catch {
        result.textContent = "Couldn’t scan that file. Try a JPEG.";
      } finally {
        e.target.value = "";
        $("submit").disabled = false;
      }
    };
  }
  for (const [btn, file] of [
    ["camera", "snap"],
    ["upload", "files"],
    ...(personal ? [["original", "originalFiles"]] : []),
  ]) {
    on(btn, () => $(file).click());
    $(file).onchange = async (e) => {
      $("submit").disabled = true;
      try {
        for (const f of e.target.files) {
          if (d.photos.length >= 6) {
            $("saveState").textContent = "Six photos per visit";
            break;
          }
          $("saveState").textContent = "Checking photo…";
          d.photos.push(
            await compress(
              f,
              personal
                ? async (canvas, img) => {
                    const line = document.createElement("p");
                    $("checks").append(line);
                    try {
                      const g = await (
                        await import("./scan.js?v=97894a133213")
                      ).scan(f, canvas, img);
                      const metres = Math.round(
                        distance(
                          { lat: +form.lat.value, lon: +form.lon.value },
                          g,
                        ),
                      );
                      line.textContent =
                        (!Number.isFinite(metres)
                          ? g.unreadable
                            ? "Metadata unavailable · using pin"
                            : "No GPS in this copy · using pin"
                          : !within(g)
                            ? "Outside Calgary · check pin"
                            : (metres > 35 ? "Check location · " : "") +
                              metres +
                              " m from pin · " +
                              g.lat.toFixed(6) +
                              ", " +
                              g.lon.toFixed(6)) +
                        (g.artist
                          ? " · QR artist suggestion: " + g.artist
                          : g.qr
                            ? " · QR found, artist unknown"
                            : " · No readable QR");
                      if (g.artist && !form.artist.value) {
                        form.artist.value = g.artist;
                        form.querySelector("details").open = true;
                      }
                      if (within(g)) {
                        const use = document.createElement("button");
                        use.type = "button";
                        use.textContent = "Use photo GPS";
                        use.onclick = () => {
                          form.lat.value = g.lat.toFixed(6);
                          form.lon.value = g.lon.toFixed(6);
                          form.querySelector("details").open = true;
                          use.textContent = "Photo GPS selected";
                          persist();
                        };
                        line.append(use);
                      }
                    } catch {
                      line.textContent = "Photo scan unavailable · using pin";
                    }
                  }
                : null,
            ),
          );
          previews();
          await persist();
        }
      } catch {
        $("saveState").textContent = "Image unavailable. Try a JPEG.";
      } finally {
        e.target.value = "";
        $("submit").disabled = false;
      }
    };
  }
  form.onsubmit = async (e) => {
    e.preventDefault();
    if ($("submit").disabled) return;
    if (personal) d.state = "queued";
    $("submit").disabled = true;
    form.inert = true;
    lock(true);
    const persisted = await persist();
    form.inert = false;
    lock(false);
    $("submit").disabled = false;
    if (!persisted) return;
    if (!within(d))
      return ($("saveState").textContent = "Check Calgary coordinates");
    $("submit").disabled = true;
    if (personal) {
      $("saveState").textContent = "Sending to shared catalogue…";
      const key = d.photos.length ? $("accessKey").value : "";
      const fields = [...form.elements];
      fields.forEach((x) => (x.disabled = true));
      let result;
      try {
        lock(true);
        result = await submit(d, key);
      } catch (err) {
        lock(false);
        fields.forEach((x) => (x.disabled = false));
        $("saveState").textContent = err.message + " Resume in Field log.";
        if (err.status === 409) {
          const separate = document.createElement("button");
          separate.type = "button";
          separate.textContent = "Keep changes as a separate draft";
          separate.onclick = async () => {
            const copy = {
              ...d,
              id: crypto.randomUUID(),
              state: "draft",
              site: d.site || "spot-" + d.id,
            };
            try {
              await db("put", copy);
              await db("delete", d.id);
              await capture(p, copy);
              $("saveState").textContent =
                "Remove photos already submitted before sending.";
            } catch {
              toast("Check device storage");
            }
          };
          $("saveState").append(separate);
        }
        return;
      }
      d.state = result.state;
      await db("put", { ...d, photos: d.legacy ? d.photos : [] }).catch(
        () => {},
      );
      lock(false);
      editing = null;
      dialog.close();
      tab("explore");
      if (d.source !== "remote" && d.status !== "Suspected corral")
        progressFor(
          p,
          d.status === statuses[3]
            ? "removed"
            : d.status === statuses[2]
              ? "missed"
              : d.status === statuses[1]
                ? "no art"
                : "visited",
        );
      toast(
        result.state === "public"
          ? "Published to the shared catalogue"
          : result.state === "review"
            ? "Submitted · awaiting owner review"
            : "Submission hidden by owner",
      );
      reloadShared().catch(() =>
        toast("Submitted · refresh to see the catalogue"),
      );
      return;
    }
    d.state = "pending";
    try {
      await db("put", d);
    } catch {
      d.state = "draft";
      $("submit").disabled = false;
      return ($("saveState").textContent = "Could not save. Check storage.");
    }
    editing = null;
    dialog.close();

    tab("explore");
    progressFor(
      p,
      d.status === statuses[2]
        ? "missed"
        : d.status === statuses[1]
          ? "no art"
          : "visited",
    );
    toast("Visit saved on this device");
    sync();
  };
}
let syncing = false,
  editing;
async function sync() {
  if (personal || syncing || !navigator.onLine) return;
  syncing = true;
  try {
    for (const d of await db("getAll")) {
      if (!["pending", "failed"].includes(d.state) || editing === d.id)
        continue;
      try {
        const { ref, state, ...submission } = d;
        await api("visit", submission);
        d.state = "synced";
        d.photos = [];
        toast("Synced · Awaiting curator review");
      } catch {
        d.state = "failed";
        toast("Upload failed · Saved in Field log");
      }
      await db("put", d);
      if (view === "log") log();
    }
  } finally {
    syncing = false;
  }
}
function tab(id) {
  view = id;
  for (const k of ["explore", "gallery", "log"])
    $(k).classList.toggle("active", k === id);
  $("canvas").hidden = $("side").hidden = id !== "explore";
  $("page").hidden = id === "explore";
  if (id === "explore") map.invalidateSize();
  if (id === "gallery") gallery();
  if (id === "log") {
    log();
    if (personal)
      api("catalogue")
        .then((rows) => {
          catalog = rows;
          if (view === "log") log();
          refresh();
        })
        .catch(() => toast("Could not refresh shared visits"));
  }
}
for (const k of ["explore", "gallery", "log"]) on(k, () => tab(k));
async function log() {
  let entries = await db("getAll").catch(() => {
    toast("Device drafts unavailable");
    return [];
  });
  if (personal)
    entries = entries.filter(
      (d) =>
        ["draft", "queued", "failed", "pending"].includes(d.state) ||
        !catalog.some((v) => v.id === d.id),
    );
  if (view !== "log") return;
  $("page").innerHTML =
    '<div class="row"><h1>Field log</h1><button id="admin">Curator review</button></div><p>Private progress on this device. Synced visits await curator review.</p><div class="tools row"><button id="undo">Undo progress</button><button id="reset">New outing</button><button id="retry">Retry sync</button></div><div class="grid">' +
    entries
      .map(
        (d, i) =>
          '<div class="card"><strong>' +
          esc(
            d.title ||
              pins.find((p) => p.id === d.ref)?.title ||
              (d.state === "private" ? "Missed stop" : "Untitled visit"),
          ) +
          "</strong><p>" +
          esc(d.date) +
          " · " +
          esc(d.status) +
          " · " +
          (d.state === "public"
            ? "Published"
            : d.state === "review"
              ? "Submitted for review"
              : d.state === "local"
                ? "Saved on this device"
                : d.state === "queued"
                  ? "Unconfirmed · resume to retry"
                  : esc(d.state)) +
          "</p>" +
          (["draft", "queued", "failed", "local", "pending"].includes(d.state)
            ? '<button data-d="' +
              i +
              '">' +
              (d.state === "local" ? "Share saved visit" : "Resume") +
              "</button>"
            : "") +
          "</div>",
      )
      .join("") +
    '</div><h3>Outing</h3><div class="grid">' +
    pins
      .filter((p) => progress[p.id])
      .map(
        (p) =>
          '<button data-ref="' +
          esc(p.id) +
          '">' +
          title(p) +
          " · " +
          progress[p.id] +
          "</button>",
      )
      .join("") +
    "</div>";
  document.querySelectorAll("[data-d]").forEach(
    (b) =>
      (b.onclick = () => {
        const d = entries[b.dataset.d];
        capture(
          { id: d.ref },
          { ...d, legacy: d.legacy || d.state === "local", state: "draft" },
        );
      }),
  );
  document.querySelectorAll("[data-ref]").forEach(
    (b) =>
      (b.onclick = () => {
        tab("explore");
        select(pins.find((p) => p.id === b.dataset.ref));
      }),
  );
  if (personal) {
    $("retry").hidden = true;
    $("retry").insertAdjacentHTML(
      "beforebegin",
      '<button id="bulk" class="primary">Import walk photos</button>',
    );
    on("bulk", bulk);
    $("admin").textContent = "Keys & review";
    $("page")
      .querySelector("p")
      .insertAdjacentHTML(
        "afterend",
        '<button class="moveAction" id="moveFromLog">Move pin</button>',
      );
    on("moveFromLog", choosePin);
    $("page").querySelector("p").textContent =
      "Each shared submission appears here. The catalogue groups them by corral. Drafts and personal walk progress stay on this device.";
    const shared = catalog
      .filter((v) => sharedVisit(v) || v.source === "remote")
      .sort((a, b) => b.date.localeCompare(a.date));
    const section = document.createElement("section");
    section.id = "sharedVisits";
    section.innerHTML =
      "<h2>Shared visits · " + shared.length + '</h2><div class="grid"></div>';
    const grid = section.querySelector(".grid");
    if (!catalogueReady)
      grid.textContent =
        "Waiting for the shared catalogue. Check your connection if visits don’t appear.";
    for (const v of shared) {
      const button = document.createElement("button");
      button.className = "card";
      button.innerHTML =
        "<strong>" +
        title(v) +
        "</strong><span>" +
        esc(v.date) +
        " · " +
        esc(v.status) +
        (v.source === "remote" ? " · Remote reference" : "") +
        "</span><small>" +
        (v.photos.length
          ? v.photos.length + (v.photos.length === 1 ? " photo" : " photos")
          : "No photo attached") +
        "</small>";
      button.onclick = () => openEntry(v, true);
      grid.append(button);
    }
    if (entries.some((d) => ["queued", "draft"].includes(d.state))) {
      $("page").append(section);
      $("page")
        .querySelector(".tools")
        .before(
          Object.assign(document.createElement("h3"), {
            textContent: "On this device",
          }),
        );
    } else {
      $("page").querySelector(".tools").before(section);
      section.insertAdjacentHTML("afterend", "<h3>On this device</h3>");
    }
  }
  on(
    "admin",
    personal
      ? () => manage({ show, esc, $, toast, refresh: reloadShared })
      : login,
  );
  on("retry", () => {
    sync();
    toast(navigator.onLine ? "Checking uploads" : "Offline");
  });
  on("undo", () => {
    if (localStorage.corralScoutUndo) {
      const [id, prev] = JSON.parse(localStorage.corralScoutUndo);
      finishedToday.delete(id);
      progress[id] = prev;
      delete localStorage.corralScoutUndo;
      save();
      render();
      log();
    } else toast("Nothing to undo");
  });
  on("reset", () => {
    finishedToday.clear();
    for (const k in progress) if (progress[k] === "skip") delete progress[k];
    forgetOrigin();
    save();
    render();
    log();
    toast("Skipped stops restored");
  });
}
const photo = (id, desc, small = false) =>
  '<img loading="lazy" src="' +
  (personal ? root + "photo/" : "/photo/") +
  id +
  (!personal && small ? "?small=1" : "") +
  '" alt="' +
  esc(desc) +
  '">';
function choosePin() {
  const sites = [
    ...new Map([...catalog].reverse().map((v) => [v.site, v])).values(),
  ].sort((a, b) => a.title.localeCompare(b.title));
  show(
    '<h2>Move pin</h2><p>Choose a shared corral. Only the owner can save a change.</p><div id="pinChoices" class="stack"></div>',
  );
  for (const v of sites) {
    const button = document.createElement("button");
    button.textContent = v.title;
    button.onclick = () => movePin(v);
    $("pinChoices").append(button);
  }
  if (!sites.length)
    $("pinChoices").textContent = catalogueReady
      ? "No shared pins yet."
      : "Loading shared pins…";
}
function movePin(entry) {
  const v = catalog.find((row) => row.site === entry.site) || entry;
  show(
    "<h2>Move pin</h2><strong>" +
      title(v) +
      '</strong><p>Drag the orange pin or tap the map to update this corral for everyone.</p><div id="pinEditor" aria-label="Location editor"></div><form id="moveForm"><div class="row"><output id="pinPosition"></output><button type="button" id="resetPin">Reset</button></div>' +
      keyField().replace("Submission key", "Owner key") +
      '<span role="status" id="pinStatus"></span><button class="primary" id="savePin" disabled>Save location</button></form>',
  );
  const editor = makeMap("pinEditor").setView(coord(v), 19);
  L.control.zoom({ position: "topleft" }).addTo(editor);
  const pin = L.marker(coord(v), {
    draggable: true,
    autoPan: true,
    title: "Drag to move corral",
    icon: L.divIcon({
      className: "moveHandle",
      html: '<div class="pin"></div>',
      iconSize: [52, 54],
      iconAnchor: [26, 47],
    }),
  }).addTo(editor);
  const form = $("moveForm"),
    status = $("pinStatus"),
    save = $("savePin");
  const point = () => {
    const { lat, lng } = pin.getLatLng();
    return { lat: +lat.toFixed(6), lon: +lng.toFixed(6) };
  };
  function update() {
    const p = point(),
      metres = distance(v, p);
    $("pinPosition").textContent = p.lat.toFixed(6) + ", " + p.lon.toFixed(6);
    save.disabled = metres < 0.1 || !within(p);
    status.textContent = !within(p)
      ? "Choose a location in Calgary."
      : metres < 0.1
        ? ""
        : dist(metres) + " from the original pin";
  }
  pin.on("move", update);
  editor.on("click", (e) => pin.setLatLng(e.latlng));
  on("resetPin", () => {
    pin.setLatLng(coord(v));
    editor.setView(coord(v), 19);
  });
  update();
  dialog.addEventListener("close", () => editor.remove(), { once: true });
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (save.disabled) return;
    const p = point();
    const key = $("accessKey").value.trim();
    save.disabled = true;
    $("resetPin").disabled = true;
    editor.getContainer().inert = true;
    status.textContent = "Saving…";
    try {
      await request(
        "location",
        { site: v.site, revision: v.revision || 0, ...p },
        key,
      );
    } catch (err) {
      if (form.isConnected) {
        save.disabled = false;
        $("resetPin").disabled = false;
        editor.getContainer().inert = false;
        status.textContent = err.message;
      }
      return;
    }
    if (form.isConnected) dialog.close();
    clearTarget();
    try {
      await reloadShared();
      if (view === "gallery") tab("gallery");
      else if (view === "explore") map.setView(coord(p), 19);
      toast("Shared location saved");
    } catch {
      toast("Location saved. Reload to refresh the map.");
    }
  };
}

function openEntry(v, site = false) {
  const rows = catalog.filter((x) =>
    site ? x.site === v.site : x.work === v.work,
  );
  if (personal) rows.sort((a, b) => b.date.localeCompare(a.date));
  history.replaceState(
    null,
    "",
    "#" + (site ? "site/" + v.site : "art/" + v.work),
  );
  show(
    "<h2>" +
      title(v) +
      "</h2><p>" +
      area(v) +
      " · Last seen " +
      rows[0].date +
      (!site && v.firstSeen !== v.lastSeen
        ? " · First seen " + v.firstSeen
        : "") +
      "</p>" +
      rows
        .map(
          (x) =>
            '<section class="stack"><a href="#art/' +
            x.work +
            '">' +
            esc(
              x.artists ||
                (x.artist ? x.artist + " (unverified)" : "Unknown artist"),
            ) +
            "</a><p>" +
            x.date +
            " · " +
            esc(x.status) +
            (x.source === "remote" ? " · Remote reference" : "") +
            (x.evidence ? " · Verified from " + esc(x.evidence) : "") +
            "</p>" +
            x.photos.map((id) => photo(id, x.description)).join("") +
            "<p>" +
            esc(x.description) +
            " " +
            (x.credit ? " · Photo by " + esc(x.credit) : "") +
            "</p></section>",
        )
        .join("") +
      '<a href="#site/' +
      v.site +
      '">Site history</a><button id="sitePhotos">Nearby photos</button><button id="report">Suggest credit, correction or removal</button>',
  );
  const openStreet = () =>
    streetSearch(v, show, () => capture({ ...v, id: v.site, reference: true }));
  on("sitePhotos", () => imagery(v, show, openStreet));
  $("sitePhotos").insertAdjacentHTML(
    "beforebegin",
    '<button id="siteStreetView">Search Street View</button>',
  );
  on("siteStreetView", openStreet);

  if (personal) {
    $("modal")
      .querySelector("h2")
      .insertAdjacentHTML(
        "afterend",
        '<div class="row"><button id="moveVisit" class="moveAction">Move pin</button><button id="morePhotos" class="primary">Add photos or visit</button></div>',
      );
    on("moveVisit", () => movePin(v));
    on("morePhotos", () => capture({ ...v, id: v.site }));
    $("modal")
      .querySelectorAll("section.stack")
      .forEach((section, i) => {
        const button = document.createElement("button");
        button.textContent = "Hide this submission · owner";
        const entry = rows[i];
        const credit = document.createElement("button"),
          source = document.createElement("button");
        credit.textContent = "Verify artist · owner";
        credit.onclick = () =>
          ownerAction(
            "Artist credit",
            "credit",
            { id: entry.id },
            input("artist", "Artist name (clear to remove)", entry.artists) +
              input("evidence", "Public evidence", entry.evidence),
          );
        source.textContent =
          entry.source === "remote"
            ? "Mark as field visit · owner"
            : "Mark as remote · owner";
        source.onclick = () =>
          ownerAction(source.textContent, "source", {
            id: entry.id,
            source: entry.source === "remote" ? "field" : "remote",
          });
        section.append(credit, source, button);
        button.onclick = async () => {
          const entry = rows[i];
          show(
            '<h2>Hide this visit and its photos?</h2><form id="hideForm">' +
              keyField().replace("Submission key", "Owner key") +
              '<button>Hide from everyone</button><span id="hideError"></span></form>',
          );
          $("hideForm").onsubmit = async (e) => {
            e.preventDefault();
            const key = $("accessKey").value;
            if (!key) return;
            try {
              await request(
                "moderate",
                { id: entry.id, publish: false },
                key.trim(),
              );
              dialog.close();
              await reloadShared();
              tab("gallery");
            } catch (err) {
              $("hideError").textContent = err.message;
            }
          };
        };
      });
  }
  on("report", () => report(v.work));
}
function report(work = "") {
  show(
    '<h2>Contact the curator</h2><form id="reportForm"><label>Credit evidence, correction or removal request<textarea required maxlength="900" name="text"></textarea></label><button class="primary">Send for review</button></form>',
  );
  $("reportForm").onsubmit = async (e) => {
    e.preventDefault();
    try {
      if (personal)
        await request("correction", {
          subject: work || "General",
          note: e.target.text.value,
        });
      else await api("report", { message: work + " " + e.target.text.value });
      dialog.close();
      toast("Sent to curator");
    } catch {
      toast("Could not send");
    }
  };
}
let checks = new Map();
function automaticPhoto(pin) {
  if (catalog.some((v) => v.site === pin.id && v.photos.length)) return;
  return checks.get(pin.id)?.match;
}
function preview(pin, item) {
  const section = document.createElement("section");
  section.className = "card scoutPreview";
  const heading = document.createElement("strong");
  heading.textContent = pin.title + (pin.corner ? " · " + pin.corner : "");
  const link = document.createElement("a"),
    img = document.createElement("img");
  link.href = item.link;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  img.src = item.src;
  img.referrerPolicy = "no-referrer";
  img.loading = "lazy";
  img.alt = "Possible corral near " + pin.title;
  img.onerror = () => img.remove();
  link.append(img, "View source");
  const caption = document.createElement("small");
  caption.textContent =
    "Possible match · " +
    item.date +
    " · " +
    Math.round(item.metres) +
    " m from pin · " +
    item.author +
    " · ";
  if (item.licenseUrl) {
    const license = document.createElement("a");
    license.href = item.licenseUrl;
    license.target = "_blank";
    license.rel = "noopener noreferrer";
    license.textContent = item.license;
    caption.append(license);
  } else caption.append(item.license);
  section.append(heading, link, caption);
  const dismiss = document.createElement("button");
  dismiss.textContent = "Dismiss match · owner";
  dismiss.onclick = () =>
    ownerAction("Dismiss match", "dismiss-match", {
      stop: pin.id,
      url: item.link,
    });
  section.append(dismiss);
  return section;
}
function showScoutResults() {
  const box = $("scoutResults");
  if (!box || view !== "gallery" || !pages || box.hidden) return;
  box.replaceChildren();
  const leads = pins.filter(
    (p) =>
      automaticPhoto(p) &&
      (!$("date").value || automaticPhoto(p).date === $("date").value) &&
      [p.title, p.corner, p.area, "Unknown artist"]
        .join(" ")
        .toLowerCase()
        .includes($("query").value.trim().toLowerCase()),
  );
  if (!leads.length) {
    if (checks.size && !$("query").value && !$("date").value) {
      const rows = [...checks.values()];
      box.textContent =
        "Background search · " +
        rows.length +
        " targets · " +
        rows.reduce((n, r) => n + (r.scanned || 0), 0) +
        " images checked · " +
        rows.filter((r) => r.failures).length +
        " partial searches · No additional matches";
    }
    return;
  }
  const title = document.createElement("h2"),
    note = document.createElement("p"),
    grid = document.createElement("div");
  title.textContent = "Possible corrals";
  note.textContent =
    "Found automatically in nearby street photos. These locations still need an in-person check.";
  grid.className = "grid";
  for (const pin of leads) {
    const card = preview(pin, automaticPhoto(pin));
    const button = document.createElement("button");
    button.textContent = "View stop";
    button.onclick = () => {
      tab("explore");
      select(pin);
    };
    card.lastChild.before(button);
    grid.append(card);
  }
  box.append(title, note, grid);
}
function showStopCheck() {
  if (!pages || !target || !$("stopCheck")) return;
  const row = checks.get(target.id),
    place = $("stopCheck");
  place.replaceChildren();
  if (!row || catalog.some((v) => v.site === target.id && v.photos.length))
    return;
  const item = automaticPhoto(target);
  if (item) place.append(preview(target, item));
  else
    place.textContent =
      "Photo search · " +
      new Date(row.checked).toLocaleDateString("en-CA") +
      " · " +
      (row.scanned
        ? row.scanned + " checked, no match"
        : "No eligible images checked") +
      (row.failures ? " · Partial results" : "");
}
async function readChecks() {
  try {
    const records = await request("photo-scout");
    checks = new Map(records.map((r) => [r.stop, r]));
    showScoutResults();
    showStopCheck();
  } catch {
    /* The map and shared visits work independently of photo search. */
  }
}

async function gallery() {
  $("page").innerHTML =
    '<div class="row"><h1>Art catalogue</h1><button id="switch">Map view</button></div><div class="tools"><input type="search" id="query" placeholder="Artist, street, neighbourhood or description"></div><div class="row"><label><span><input type="checkbox" id="unknown"> Unknown artist</span></label><label>Seen on<input type="date" id="date"></label><button id="contact">Contact curator</button></div><div id="results"></div>';
  if (personal) {
    $("page").querySelector("h1").textContent = "Shared catalogue";
    $("contact").insertAdjacentHTML(
      "beforebegin",
      '<button class="moveAction" id="moveFromCatalogue">Move pin</button>',
    );
    on("moveFromCatalogue", choosePin);
  }
  $("results").insertAdjacentHTML(
    "afterend",
    '<section id="scoutResults"></section>',
  );
  let mapped = false;
  function draw() {
    const matches = (v) =>
      (!$("unknown").checked || !v.artists) &&
      (!$("date").value || v.date === $("date").value) &&
      [v.title, v.area, v.artists || "Unknown artist", v.description, v.artist]
        .join(" ")
        .toLowerCase()
        .includes($("query").value.toLowerCase());
    const cards = personal
      ? catalogueCards(catalog, matches)
      : catalog.filter(matches).map((visit) => ({ visit, cover: visit }));
    const rows = cards.map((c) => c.visit);
    $("results").innerHTML = !rows.length
      ? '<div class="card"><h3>' +
        (!catalog.length
          ? personal
            ? "No shared visits yet"
            : "No approved observations yet"
          : "No matches") +
        (personal
          ? "</h3><p>Record a visit from the map to share photos.</p></div>"
          : "</h3><p>Reviewed photographs and site histories appear here.</p></div>")
      : mapped
        ? '<div id="artmap"></div>'
        : '<div class="grid">' +
          cards
            .map(
              ({ visit: v, cover }) =>
                '<button class="card">' +
                (cover?.photos.length
                  ? photo(cover.photos[0], cover.description, true)
                  : esc(v.status)) +
                "<strong>" +
                title(v) +
                "</strong><p>" +
                esc(
                  v.artists ||
                    (v.artist ? v.artist + " (unverified)" : "Unknown artist"),
                ) +
                " · " +
                v.date +
                "</p></button>",
            )
            .join("") +
          "</div>";
    $("scoutResults").hidden = mapped;
    showScoutResults();
    if (mapped && rows.length) {
      const m = makeMap("artmap");
      m.fitBounds(rows.map(coord), { maxZoom: 16, padding: [40, 40] });
      rows.forEach((v) => marker(m, v, () => openEntry(v, true)));
    } else
      $("results")
        .querySelectorAll("button")
        .forEach((b, i) => (b.onclick = () => openEntry(rows[i], personal)));
  }
  on("switch", () => {
    mapped = !mapped;
    $("switch").textContent = mapped ? "Grid view" : "Map view";
    draw();
  });
  on("contact", () => report());
  for (const id of ["query", "date", "unknown"]) $(id).oninput = draw;
  draw();
  try {
    catalog = await api("catalogue");
    if (view === "gallery") draw();
  } catch {
    toast("Catalogue offline");
  }
}
function permalink() {
  const editorPage =
    pages && location.pathname.endsWith("/move.html") && !location.hash;
  const [type, id] = editorPage
    ? ["move", new URLSearchParams(location.search).get("site")]
    : location.hash.slice(1).split("/");
  if (editorPage) history.replaceState(null, "", "./?map=11");
  if (personal && type === "catalogue") {
    tab("gallery");
    return;
  }
  if (personal && type === "move") {
    const v = catalog.find((v) => v.site === id);
    if (v) movePin(v);
    else choosePin();
    return;
  }
  const v =
    id && catalog.find((v) => (type === "site" ? v.site : v.work) === id);
  if (v) {
    tab("gallery");
    openEntry(v, type === "site");
  }
}
window.onhashchange = permalink;
dialog.onclose = () => {
  if (location.hash) history.replaceState(null, "", location.pathname);
};
function login() {
  show(
    '<h2>Curator access</h2><form id="login">' +
      input("key", "Curator key", "", 'type="password" required') +
      '<button class="primary">Sign in</button><p id="error"></p></form>',
  );
  $("login").onsubmit = (e) => {
    e.preventDefault();
    queue(e.target.key.value);
  };
}
async function queue(key) {
  const admin = (path, body) => api("admin/" + path, body, key);
  try {
    const { visits, reports } = await admin("queue");
    catalog = await api("catalogue");
    show('<h2>Review queue</h2><div id="pending" class="stack"></div>');
    async function review(body) {
      try {
        await admin("review", body);
        await queue(key);
      } catch {
        alert("Review failed. Check site, installation and evidence.");
      }
    }
    for (const v of visits) {
      const f = document.createElement("form");
      f.onsubmit = (e) => e.preventDefault();
      f.innerHTML =
        "<h3>" +
        title(v) +
        "</h3><p>" +
        area(v) +
        " · " +
        v.lat +
        ", " +
        v.lon +
        " · " +
        v.date +
        " · " +
        esc(v.status) +
        "</p><p>" +
        esc(v.description) +
        " · Photo credit " +
        esc(v.credit || "Anonymous") +
        "</p><p>Private notes · " +
        esc(v.notes) +
        " · Suggested artist " +
        esc(v.artist) +
        '</p><div class="stack"></div><label>Match site and installation<select name="match"><option value="">New site</option>' +
        catalog
          .map(
            (x, i) =>
              '<option value="s' +
              i +
              '">' +
              title(x) +
              ' · new installation</option><option value="w' +
              i +
              '">' +
              title(x) +
              " · " +
              x.date +
              " · same installation</option>",
          )
          .join("") +
        '</select></label><label><span><input type="checkbox" name="correct"> Update site position and title</span></label>' +
        input("artists", "Verified artists (comma separated)") +
        input("evidence", "Supporting evidence") +
        '<label><span><input type="checkbox" required> Checked location, rights, consent, faces, plates and credits</span></label><button class="primary">Approve</button><button type="button">Hide submission</button>';
      f.querySelector(".primary").disabled = true;
      $("pending").append(f);
      for (const id of v.photos) {
        const res = await fetch("/admin/photo/" + id, {
          headers: { Authorization: "Bearer " + key },
        });
        if (!res.ok) throw Error();
        const img = new Image();
        img.alt = "Review photo";
        img.src = URL.createObjectURL(await res.blob());
        img.onload = () => URL.revokeObjectURL(img.src);
        f.querySelector("div").append(img);
      }
      f.querySelector(".primary").disabled = false;
      f.onsubmit = (e) => {
        e.preventDefault();
        const value = f.match.value,
          x = catalog[value.slice(1)];
        review({
          id: v.id,
          checked: true,
          site: x?.site,
          work: value.startsWith("w") ? x.work : "",
          correct: f.correct.checked,
          artists: f.artists.value,
          evidence: f.evidence.value,
        });
      };
      f.lastChild.onclick = () => review({ id: v.id, decision: "hide" });
    }
    if (!visits.length) $("pending").innerHTML = "<p>No pending visits</p>";
    for (const r of reports) {
      const b = document.createElement("button");
      b.textContent = "Resolve · " + r.message;
      b.onclick = () => review({ id: r.id, decision: "resolve" });
      $("pending").append(b);
    }
    for (const v of catalog) {
      const f = document.createElement("form");
      f.innerHTML =
        "<strong>" +
        title(v) +
        " · " +
        v.date +
        "</strong><p>" +
        v.work +
        "</p>" +
        input("artists", "Artist credit", v.artists) +
        input("evidence", "Evidence", "", "required") +
        '<button>Update credit</button><button type="button">Unpublish</button>';
      f.onsubmit = async (e) => {
        e.preventDefault();
        await admin("credit", {
          work: v.work,
          artists: f.artists.value,
          evidence: f.evidence.value,
        });
        queue(key);
      };
      f.lastChild.onclick = () => review({ id: v.id, decision: "hide" });
      $("pending").append(f);
    }
  } catch (e) {
    if ($("error")) $("error").textContent = e.message;
    else alert(e.message);
  }
}
on("help", () => {
  show(
    '<h2>Corral Scout</h2><p>Explore Calgary’s scooter corrals. Select a pin or find a nearby stop. Use Filters to switch between missing photos and unvisited stops. Import a walk from Field log. Orange marks unvisited stops. Green includes shared visits by default. Choose Filters to count only visits on this device.</p><p>A number groups nearby stops. Tap to zoom in. Missed stops stay on the map and are excluded from unvisited walks until you choose Revisit. Choose Satellite for overhead imagery from Esri. Imagery may predate the corrals. Tap the crosshair to set a starting point. Routes send coordinates to Valhalla. Use Add corral to document an unmarked location. Private drafts remain in this browser.</p><button id="sources">Data sources</button><button id="contactUs">Corrections and removals</button>',
  );
  on("sources", () => $("source").click());

  on("contactUs", () => report());
});
icons();
if (field) {
  document.querySelector(".hero h1").textContent = "All Calgary";
  $("nearest").insertAdjacentHTML(
    "afterend",
    '<p id="fieldNote">Checking citywide listings…</p>',
  );
}
if (pages) {
  readChecks();
  setInterval(() => {
    if (!document.hidden) readChecks();
  }, 300000);
  document.querySelector(".hero h1").textContent = "Explore Calgary";
  $("all").textContent = "All stops";
  $("search").placeholder = "Search locations";
  $("nearest").insertAdjacentHTML(
    "afterend",
    '<div id="pilotNote">Checking Calgary listings… <button hidden class="link" id="fieldLink">Retry</button></div>',
  );
  on("fieldLink", async () => {
    await refresh();
    fit();
  });
}
if ("serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js");
api("catalogue")
  .then((rows) => {
    catalog = rows;
    if (view === "log") log();
    permalink();
  })
  .catch(() => {
    if (pages && location.pathname.endsWith("/move.html")) {
      show(
        '<h2>Move pin</h2><p>The shared locations could not load. Check your connection and try again.</p><button id="retryPins">Try again</button>',
      );
      on("retryPins", () => location.reload());
    } else toast("Shared catalogue offline");
  })
  .finally(refresh);
setInterval(() => {
  if (
    !document.hidden ||
    feeds.some((f) => f.updated * 1000 < Date.now() - 540000)
  )
    refresh();
  if (personal && !document.hidden)
    api("catalogue")
      .then((rows) => {
        if (JSON.stringify(rows) !== JSON.stringify(catalog)) {
          catalog = rows;
          if (view === "log") log();
          refresh();
          if (
            view === "gallery" &&
            !dialog.open &&
            !$("query")?.value &&
            !$("date")?.value &&
            !$("unknown")?.checked &&
            !$("artmap")
          )
            gallery();
        }
      })
      .catch(() => {});
  sync();
}, 55000);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && pages) refresh();
});
window.addEventListener("online", () => {
  if (personal) reloadShared().catch(refresh);
  else refresh();
  sync();
});
window.addEventListener("offline", render);
sync();

function lock(active) {
  $("close").disabled = active;
  dialog.oncancel = active ? (e) => e.preventDefault() : null;
}
function ownerAction(label, path, body, inputs = "") {
  show(
    "<h2>" +
      esc(label) +
      '</h2><form id="ownerForm">' +
      inputs +
      keyField().replace("Submission key", "Owner key") +
      '<button class="primary">Confirm</button><p role="status"></p></form>',
  );
  $("ownerForm").onsubmit = async (e) => {
    e.preventDefault();
    const form = e.target;
    try {
      await request(
        path,
        { ...body, ...Object.fromEntries(new FormData(form)) },
        $("accessKey").value.trim(),
      );
      dialog.close();
      await Promise.all([reloadShared(), readChecks()]);
      if (view === "gallery") gallery();
      toast("Saved");
    } catch (err) {
      form.querySelector("p").textContent = err.message;
    }
  };
}
function bulk() {
  const stops = [...pins];
  show(
    '<h2>Import walk photos</h2><p>Choose original camera files. Check the suggested pins, dates and permission to publish. Select a stop manually for missing GPS or close corners. Each group of up to six photos becomes one visit.</p><form id="walkForm"><input type="file" accept="image/*" multiple required id="files"><div id="choices"></div>' +
      keyField() +
      '<p role="status" id="count"></p><button disabled id="sendWalk" class="primary">Submit reviewed photos</button></form>',
  );
  const form = $("walkForm"),
    picker = $("files"),
    button = $("sendWalk"),
    choices = $("choices"),
    status = $("count");
  const entries = [];
  picker.onchange = async () => {
    entries.length = 0;
    choices.replaceChildren();
    button.disabled = picker.disabled = true;
    try {
      const { walkInfo } = await import("./scan.js?v=97894a133213");
      const seen = new Set();
      for (const file of picker.files) {
        if (!form.isConnected) return;
        status.textContent = "Checking " + file.name;
        try {
          const { position, date } = await walkInfo(file);
          const { options, suggestion } = photoOptions(stops, position);
          const photo = await compress(file);
          if (seen.has(photo)) continue;
          seen.add(photo);
          const card = document.createElement("section");
          card.className = "stack";
          card.innerHTML =
            '<img style="width:100%;max-height:220px;object-fit:contain" alt="' +
            esc(file.name) +
            '" src="data:image/jpeg;base64,' +
            photo +
            '"><label>' +
            (!Number.isFinite(position.lat)
              ? "No GPS"
              : suggestion
                ? "Suggested location"
                : "Check location") +
            '<select required style="max-width:100%"><option value="">Choose corral</option><option value="skip">Skip this photo</option>' +
            options
              .map(
                ({ pin, m }, i) =>
                  '<option value="' +
                  i +
                  '" ' +
                  (pin === suggestion ? "selected" : "") +
                  ">" +
                  (Number.isFinite(m) ? dist(m) + " · " : "") +
                  title(pin) +
                  " " +
                  esc(pin.corner) +
                  "</option>",
              )
              .join("") +
            "</select></label><label>" +
            (date ? "Photo date" : "No capture date · check date") +
            '<input type="date" required value="' +
            (date || new Date().toLocaleDateString("sv-SE")) +
            '"></label>';
          choices.append(card);
          entries.push({
            photo,
            options,
            stop: card.querySelector("select"),
            date: card.querySelector("input"),
          });
        } catch {
          choices.append(
            document.createTextNode(
              file.name + " could not be read. Try JPEG.",
            ),
          );
        }
      }
      status.textContent =
        entries.length + " distinct readable photos of " + picker.files.length;
      button.disabled = !entries.length;
    } catch {
      status.textContent = "Couldn’t load photo tools. Reconnect and retry.";
    } finally {
      picker.disabled = false;
    }
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    const groups = new Map(),
      drafts = [];
    for (const { photo, options, stop, date } of entries) {
      if (stop.value === "skip") continue;
      const p = options[Number(stop.value)].pin,
        k = p.id + "/" + date.value;
      let d = groups.get(k);
      if (!d || d.photos.length === 6) {
        d = {
          id: crypto.randomUUID(),
          ref: p.id,
          site: p.site || p.id,
          work: p.work || "",
          title: [p.title, p.corner].filter(Boolean).join(" · "),
          area: p.area || "",
          credit: "",
          artist: "",
          description: "",
          date: date.value,
          lat: p.lat,
          lon: p.lon,
          photos: [],
          source: "field",
          status: statuses[0],
          state: "queued",
        };
        groups.set(k, d);
        drafts.push(d);
      }
      d.photos.push(photo);
    }
    if (!drafts.length) {
      status.textContent = "Choose a stop for at least one photo.";
      return;
    }
    const key = $("accessKey").value.trim();
    lock(true);
    const fields = [...form.elements];
    fields.forEach((x) => (x.disabled = true));
    let saved = 0,
      review = 0,
      staged = false;
    try {
      const tx = (await store).transaction("entries", "readwrite");
      await new Promise((resolve, reject) => {
        tx.oncomplete = resolve;
        tx.onabort = reject;
        for (const d of drafts) tx.objectStore("entries").add(d);
      });
      staged = true;
      for (const d of drafts) {
        status.textContent =
          "Submitting visit " + (saved + 1) + " of " + drafts.length;
        const { state } = await submit(d, key);
        await db("put", { ...d, state, photos: [] });
        if (state === "review") review++;
        saved++;
        finishedToday.add(d.ref);
        progress[d.ref] = "visited";
      }
      save();
      dialog.close();
      toast(saved + " visits received · " + review + " awaiting review");
    } catch (err) {
      if (!staged) {
        fields.forEach((x) => (x.disabled = false));
        status.textContent = "Couldn’t save drafts. Check device storage.";
        return;
      }
      show(
        "<h2>" +
          saved +
          " of " +
          drafts.length +
          " confirmed</h2><p>" +
          esc(err.message) +
          "</p><p>Resume unconfirmed visits in Field log. Retry unchanged to avoid duplicates.</p>",
      );
    } finally {
      lock(false);
      if (staged) {
        log();
        reloadShared().catch(() => {});
      }
    }
  };
}
