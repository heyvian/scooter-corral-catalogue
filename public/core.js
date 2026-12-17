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
  try {
    const ranked = [];
    for (let i = 0; i < byLine.length; i += 35) {
      const group = byLine.slice(i, i + 35);
      if (group.length === 1) group.push(group[0]);
      const values = await walk(origin, group);
      if (!Array.isArray(values) || values.length !== group.length)
        throw Error();
      values.forEach((km, j) => {
        if (Number.isFinite(km) && byLine[i + j])
          ranked.push({ ...group[j], metres: km * 1000 });
      });
    }
    return ranked.sort((a, b) => a.metres - b.metres);
  } catch {
    return byLine;
  }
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
