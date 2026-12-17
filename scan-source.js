import { gps } from "exifr";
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
export async function scan(file, canvas) {
  const g = await gps(file).catch(() => null);
  const { width: w, height: h } = canvas;
  let code;
  try {
    if (window.BarcodeDetector)
      code = (
        await new BarcodeDetector({ formats: ["qr_code"] }).detect(canvas)
      )[0]?.rawValue;
  } catch {}
  try {
    if (!code)
      code = jsQR(
        canvas.getContext("2d").getImageData(0, 0, w, h).data,
        w,
        h,
      )?.data;
  } catch {}
  return {
    lat: g?.latitude,
    lon: g?.longitude,
    artist: code ? artist(code)?.trim().slice(0, 100) : "",
    qr: !!code,
  };
}
