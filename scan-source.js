import { gps, parse } from "exifr";
import jsQR from "jsqr";
function artist(text) {
  try {
    const data = JSON.parse(text);
    if (typeof data?.artist === "string") return data.artist;
  } catch {}
  const label = text.match(
    /^(?:art(?:ist|work by)|artist name|by)\s*[:=-]\s*([^\n]{2,100})/im,
  );
  if (label) return label[1];
  try {
    const u = new URL(text);
    if (!/^https?:$/.test(u.protocol)) return;
    const m = u.pathname.match(/^\/artists?\/([^/]+)\/?$/i);
    if (m) return decodeURIComponent(m[1]).replace(/[-_]/g, " ");
    if (
      /^(www\.)?instagram\.com$/.test(u.hostname) &&
      /^\/[\w.]+\/?$/.test(u.pathname)
    )
      return "@" + u.pathname.split("/")[1];
  } catch {}
}
// XMP may use decimal degrees, degrees/minutes, or DMS.
function coordinate(raw, axis) {
  if (!raw) return;
  const match = String(raw)
    .trim()
    .match(
      /^(-?\d+(?:\.\d+)?)(?:,\s*(\d+(?:\.\d+)?))?(?:,\s*(\d+(?:\.\d+)?))?\s*([NSEW])?$/i,
    );
  if (!match) return;
  const [, deg, min = 0, sec = 0, ref = ""] = match;
  if (+min >= 60 || +sec >= 60 || (ref && !axis.includes(ref.toUpperCase())))
    return;
  return (
    (Math.abs(+deg) + min / 60 + sec / 3600) *
    (/S|W/i.test(ref) || deg < 0 ? -1 : 1)
  );
}
async function locationFromFile(file) {
  try {
    const bytes = await file.arrayBuffer();
    const g = await gps(bytes).catch(() => null);
    if (
      Number.isFinite(g?.latitude) &&
      Number.isFinite(g.longitude) &&
      (g.latitude || g.longitude)
    )
      return { lat: g.latitude, lon: g.longitude };
    const header = new TextDecoder().decode(bytes.slice(0, 2097152));
    const field = (name) =>
      header.match(
        new RegExp(
          "exif:GPS" + name + '(?:\\s*=\\s*["\x27]|>)([^"\x27<]{1,48})',
          "i",
        ),
      )?.[1];
    const lat = coordinate(field("Latitude"), "NS"),
      lon = coordinate(field("Longitude"), "EW");
    if (Number.isFinite(lat) && Number.isFinite(lon) && (lat || lon))
      return { lat, lon };
    return {};
  } catch {
    return { unreadable: true };
  }
}
async function readCode(canvas, original) {
  const native = async (image) => {
    try {
      if (window.BarcodeDetector) {
        const codes = await new BarcodeDetector({
          formats: ["qr_code"],
        }).detect(image);
        return (codes.find((c) => artist(c.rawValue)) || codes[0])?.rawValue;
      }
    } catch {}
  };
  const decode = (c) => {
    try {
      return jsQR(
        c
          .getContext("2d", { willReadFrequently: true })
          .getImageData(0, 0, c.width, c.height).data,
        c.width,
        c.height,
        { inversionAttempts: "attemptBoth" },
      )?.data;
    } catch {}
  };
  let code = (await native(original)) || decode(canvas);
  if (code) return code;
  // Overlapping regions keep a small, off-centre code intact at higher resolution.
  const tile = document.createElement("canvas");
  const w = Math.ceil(original.width * 0.56),
    h = Math.ceil(original.height * 0.56);
  const scale = Math.min(2, 1400 / Math.max(w, h));
  tile.width = Math.ceil(w * scale);
  tile.height = Math.ceil(h * scale);
  const ctx = tile.getContext("2d", { willReadFrequently: true });
  ctx.filter = "contrast(135%)";
  for (const [x, y] of [
    [0.5, 0.5],
    [0, 1],
    [1, 1],
    [0, 0],
    [1, 0],
  ]) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    ctx.drawImage(
      original,
      (original.width - w) * x,
      (original.height - h) * y,
      w,
      h,
      0,
      0,
      tile.width,
      tile.height,
    );
    code = decode(tile);
    if (code) return code;
  }
}
export async function scan(file, canvas, original = canvas) {
  const position = await locationFromFile(file);
  const code = await readCode(canvas, original).catch(() => null);
  return {
    ...position,
    artist: code ? artist(code)?.trim().slice(0, 100) : "",
    qr: !!code,
  };
}

export async function walkInfo(file) {
  const position = await locationFromFile(file);
  const tags = await parse(await file.arrayBuffer(), {
    pick: ["DateTimeOriginal"],
    reviveValues: false,
  }).catch(() => null);
  const date = String(tags?.DateTimeOriginal || "").match(
    /^(\d{4})[:-](\d\d)[:-](\d\d)/,
  );
  return { position, date: date?.slice(1).join("-") };
}
