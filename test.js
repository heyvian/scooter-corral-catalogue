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
  assert.equal(
    new URL(links["Street View"]).searchParams.get("viewpoint"),
    "51.01,-114.02",
  );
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
