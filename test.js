import test from "node:test";
import assert from "node:assert/strict";
import { normalize, source } from "./feeds.js";
import { rank } from "./public/core.js";
const station = (station_id, name) => ({
  lat: 51,
  lon: -114,
  station_id,
  name,
  is_virtual_station: true,
});
const doc = (stations) => ({
  last_updated: Date.now() / 1000,
  data: { stations },
});
test("corners, virtual pins, capitalisation, suffix, invalid range and unrelated mats", () => {
  const { pins, flagged } = normalize(
    "Lime",
    doc([
      station("a", "BELTLINE - Street [CORRAL][NW Corner]"),
      station("b", "BELTLINE - Street [Corral][SE Corner]"),
      station("c", "OTHER - 17 Ave CORRAL east"),
      station("d", "Mat"),
      { ...station("e", "Corral"), lat: -114 },
    ]),
  );
  assert.equal(flagged, 1);
  assert.equal(pins.length, 3);
  assert.ok(pins.every((x) => x.central));
  assert.deepEqual(
    pins.map((p) => p.corner),
    ["NW Corner", "SE Corner", ""],
  );
  assert.equal(pins[2].title, "17 Ave east");
});
test("ID changes stay distinct, empty Bird, malformed and stale feeds", () => {
  const pin = (id) => normalize("Lime", doc([station(id, "Corral")])).pins[0];
  assert.notEqual(pin("a").id, pin("b").id);
  assert.deepEqual(normalize("Bird", doc([])).pins, []);
  assert.throws(() => normalize("Bird", doc(null)));
  assert.ok(normalize("Bird", doc([]), Date.now() + 350000).stale);
});
test("discovery follows advertised URL, concurrent requests share fetches", async () => {
  let calls = 0;
  const f = source("Bird", async (url) => {
    calls++;
    return url.endsWith("/changed")
      ? doc([])
      : {
          data: {
            en: {
              feeds: [
                {
                  name: "station_information",
                  url: "https://mds.bird.co/changed",
                },
              ],
            },
          },
        };
  });
  const [a] = await Promise.all([f(), f(), f()]);
  assert.equal(a.error, null);
  assert.equal(calls, 2);
});
test("barriers change walk order, unreachable excluded, failures fall back", async () => {
  const origin = { lat: 51, lon: -114 },
    items = [0.001, 0.002, 0.003].map((dx) => ({ ...origin, lat: 51 + dx }));
  const results = await rank(origin, items, async () => [1.2, null, 0.4]);
  assert.equal(results.length, 2);
  assert.equal(results[0].lat, items[2].lat);
  assert.equal(
    (
      await rank(origin, items, async () => {
        throw Error();
      })
    )[0].lat,
    items[0].lat,
  );
});

import { linksFor, street } from "./public/imagery.js";
test("map links use only the selected site and encode location names", () => {
  const links = Object.fromEntries(
    linksFor({
      lat: 51.01,
      lon: -114.02,
      title: "4 St & 17 Ave",
      origin: { lat: 51.3, lon: -114.1 },
    }),
  );
  assert(!Object.values(links).some((url) => url.includes("map_action=pano")));
  assert.equal(
    new URL(links["Google Maps"]).searchParams.get("query"),
    "51.01,-114.02",
  );
  assert.match(
    new URL(links["Social posts"]).searchParams.get("q"),
    /4 St & 17 Ave/,
  );
  assert.ok(
    Object.values(links).every(
      (u) => u.startsWith("https://") && !u.includes("51.3"),
    ),
  );
});
test("street photos exclude distant or unsafe URLs and repeated sequences", async (t) => {
  const sample = {
    lat: 51,
    lng: -114,
    imageLthUrl: "https://cdn.kartaview.org/test",
    shotDate: "2025-07-20 10:00:00",
    sequenceId: 3,
    sequenceIndex: 2,
  };
  t.mock.method(globalThis, "fetch", async () => ({
    ok: true,
    json: async () => ({
      result: {
        data: [
          sample,
          sample,
          { ...sample, sequenceId: 1, lat: 51.5 },
          { ...sample, sequenceId: 2, imageLthUrl: "http://example.com" },
        ],
      },
    }),
  }));
  assert.equal((await street({ lat: 51, lon: -114 })).length, 1);
});

import { findPanels } from "./public/recognition.js";
import { captureDate } from "./public/imagery.js";
test("capture date excludes pre-pilot, incomplete, invalid and future dates", () => {
  for (const value of [
    "2024-06-30",
    "2018-02-02",
    "2024",
    "2025-02-31",
    "2100-08-22",
    undefined,
  ])
    assert.equal(captureDate(value), null);
  assert.equal(captureDate("2024-07-15 10:00:00.000"), "2024-07-15");
});
test("recognition needs adjacent painted panels with visible framing", () => {
  const width = 320,
    height = 200,
    data = new Uint8ClampedArray(width * height * 4);
  const detect = () => findPanels({ width, height, data });
  const fill = (x, y, w, h, rgb) => {
    for (let j = y; j < y + h; j++)
      for (let i = x; i < x + w; i++) data.set(rgb, 4 * (j * width + i));
  };
  fill(0, 0, width, height, [40, 40, 40]);
  fill(50, 100, 127, 40, [215, 215, 215]);
  fill(56, 106, 54, 28, [10, 150, 170]);
  assert.equal(detect(), null);
  fill(116, 106, 55, 28, [250, 65, 30]);
  assert.ok(detect());
});

import { walkState, coveredPilot } from "./public/core.js";
test("shared visits appear without local progress and remain separate from personal walks", () => {
  const p = { site: "abc", id: "abc", status: "Artwork present" };
  const progress = {};
  assert.equal(walkState(p, progress), "visited");
  assert.equal(walkState(p, progress, true), undefined);
  assert.deepEqual(progress, {});
  assert.equal(walkState(p, { abc: "revisit" }), "revisit");
  assert.equal(walkState({ ...p, status: "Suspected corral" }, {}), undefined);
  assert.equal(
    walkState({ ...p, status: "Couldn’t find corral" }, {}),
    "missed",
  );
});
test("only the generic pilot disappears when a nearby confirmed intersection matches", () => {
  const lead = { pilot: true, title: "17 Ave + 5 St SW", lat: 51, lon: -114 };
  const record = {
    site: "a",
    lat: 51,
    lon: -114.0002,
    status: "Artwork present",
    title: "17th Ave and 5A Street",
  };
  assert.equal(coveredPilot(lead, [record]), false);
  const other = { ...record, title: "17th Ave and 5th Street" };
  assert.equal(coveredPilot(lead, [other]), true);
  assert.equal(coveredPilot(lead, [{ ...other, lat: 51.01 }]), false);
  assert.equal(coveredPilot({ ...lead, pilot: false }, [other]), false);
});

import { catalogueCards } from "./public/core.js";
test("catalogue keeps opposite pins separate and searches historical notes without losing covers", () => {
  const first = { site: "a", work: "w", date: "2026-02-01", photos: ["front"] };
  const note = { ...first, photos: [], description: "flowers" };
  const other = { ...first, site: "b", photos: ["other"] };
  const visits = [first, note, other];
  assert.deepEqual(
    catalogueCards(visits).map((c) => c.visit),
    [first, other],
  );
  assert.deepEqual(
    catalogueCards(visits, (v) => v.description === "flowers"),
    [{ visit: note, cover: first }],
  );
  assert.equal(
    catalogueCards([{ ...note, work: "new", date: "2026-03-01" }, first])[0]
      .cover,
    undefined,
  );
  assert.equal(visits.length, 3);
});
import { coveredListings } from "./public/core.js";
test("only one provider pin per documented stop is suppressed, keeping separate corners", () => {
  const listing = {
    provider: "Test",
    id: "x",
    title: "12 Ave + 5 St SW",
    lat: 51,
    lon: -114,
    corner: "NE Corner",
  };
  const visit = {
    site: "a",
    id: "a",
    title: "12th Avenue and 5th Street",
    lat: 51.0001,
    lon: -114,
    status: "Artwork present",
  };
  const other = { ...listing, id: "y", lat: 51.00026 };
  assert.deepEqual([...coveredListings([other, listing], [visit])], ["x"]);
  for (const changed of [
    { lat: 51.001 },
    { title: "12 Ave + 5A St" },
    { title: "12 Ave + 5 St · NW Corner" },
    { status: "Couldn’t find corral" },
  ]) {
    assert.equal(
      coveredListings([listing], [{ ...visit, ...changed }]).size,
      0,
    );
  }
});
import { datedViews } from "./public/imagery.js";
test("only dated project panoramas, newest first then nearest", () => {
  const pin = { lat: 51, lon: -114 };
  const view = (id, date, lat = 51) => ({ ...pin, id, date, lat });
  const views = [
    view("old", "2023-07"),
    view("prior", "2024-06"),
    view("start", "2024-07"),
    view("missing"),
    view("invalid", "2025-13"),
    view("future", "2999-01"),
    view("far", "2026-07", 51.0001),
    view("near", "2026-07"),
    view("", "2026-08"),
    view("near", "2025-04"),
    null,
  ];
  assert.deepEqual(
    datedViews(pin, views).map((v) => v.id),
    ["near", "far", "start"],
  );
  assert.deepEqual(datedViews(pin, undefined), []);
});

import { photoOptions, needsPhoto, segmentDistance } from "./public/core.js";
import { submit } from "./public/community.js";
test("Opposite corners and missing GPS require a choice", () => {
  const a = { lat: 51, lon: -114 },
    b = { lat: 51.0002, lon: -114 };
  assert.equal(photoOptions([a, b], {}).suggestion, null);
  assert.equal(photoOptions([a, b], { ...a, lat: 51.0001 }).suggestion, null);
  assert.equal(photoOptions([b, a], a).suggestion, a);
  assert.equal(segmentDistance(a, [51, -114.01], [51, -113.99]), 0);
});
test("Only recent field photos cover the current artwork", () => {
  const p = {
    id: "one",
    site: "one",
    status: "Artwork present",
    work: "work",
    date: "2025-10-15",
    photos: ["one"],
  };
  const need = (changes) =>
    needsPhoto(p, [{ ...p, ...changes }], Date.parse("2026-03-01"));
  assert.equal(need({}), false);
  for (const changes of [
    { source: "remote" },
    { work: "prev" },
    { photos: [] },
    { date: "2024-09-02" },
  ])
    assert.equal(need(changes), true);
});
test("Failed matrix subsets keep known routes and exclusions", async () => {
  const a = { lat: 51, lon: -114 };
  const result = await rank(
    a,
    Array.from({ length: 36 }, (_, id) => ({ ...a, id })),
    async (_, g) => {
      if (g.length < 35) throw Error();
      return g.map((p) => (p.id ? 1 : null));
    },
  );
  assert.equal(result.length, 35);
  assert.equal(result[0].metres, 1000);
  assert.equal(result.at(-1).id, 35);
});
test("Never accept a stale upload receipt or wrong count", async (t) => {
  const d = { id: "id", photos: ["a", "b"] };
  let count = 2,
    receipt;
  t.mock.method(globalThis, "fetch", async (_, opts) => {
    const { createHash } = await import("node:crypto");
    receipt ??= createHash("sha256").update(opts.body).digest("hex");
    return Response.json({ id: "id", receipt, count, state: "public" });
  });
  await submit(d, "");
  await assert.rejects(submit({ ...d, photos: ["c", "b"] }, ""));
  count = 1;
  await assert.rejects(submit(d, ""));
});
