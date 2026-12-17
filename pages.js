// Public mode uses only independent City intersection data and on-device observations.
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
