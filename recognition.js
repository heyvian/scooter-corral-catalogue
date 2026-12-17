// A conservative visual cue for Calgary's painted corrals: two colourful,
// adjacent panels separated and surrounded by pale metal rails.
// Input is RGBA resized to at most 480 × 360. Integral images let us
// check each candidate rectangle without rescanning its pixels.
export function findPanels({ width, height, data }) {
  const stride = width + 1;
  const paint = new Uint32Array(stride * (height + 1)),
    metal = new Uint32Array(paint.length);
  for (let y = 0; y < height; y++) {
    let colour = 0,
      light = 0;
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4,
        r = data[i],
        g = data[i + 1],
        b = data[i + 2];
      const min = Math.min(r, g, b),
        max = Math.max(r, g, b);
      if (max - min > 58 && max > 105) colour++;
      if (min > 130 && max - min < 48) light++;
      const j = (y + 1) * stride + x + 1;
      paint[j] = paint[j - stride] + colour;
      metal[j] = metal[j - stride] + light;
    }
  }
  function fraction(table, x, y, w, h) {
    const a = y * stride + x,
      b = a + h * stride;
    return (table[b + w] - table[b] - table[a + w] + table[a]) / (w * h);
  }
  let match = null,
    best = 0;
  for (
    let h = 18;
    h < Math.min(height * 0.4, width / 2);
    h = Math.ceil(h * 1.12)
  ) {
    const step = Math.max(1, Math.round(h * 0.045)),
      rail = Math.max(2, Math.round(h * 0.15));
    for (const aspect of [1.1, 1.3, 1.5, 1.7, 1.9]) {
      const w = Math.round(h * aspect);
      if (2 * w < width * 0.12) continue;
      for (let y = Math.floor(height * 0.3); y + h <= height; y += step) {
        for (let x = 0; x + 2 * w + rail <= width; x += step) {
          const left = fraction(
            paint,
            x + rail,
            y + rail,
            w - rail,
            h - 2 * rail,
          );
          if (left < 0.29) continue;
          const right = fraction(
            paint,
            x + w + rail,
            y + rail,
            w - rail,
            h - 2 * rail,
          );
          if (right < 0.29) continue;
          const divider = fraction(metal, x + w, y, rail, h);
          if (divider < 0.53) continue;
          const side1 = fraction(metal, x, y, rail, h),
            side2 = fraction(metal, x + 2 * w, y, rail, h);
          if (Math.min(side1, side2) < 0.33) continue;
          const top = fraction(metal, x, y, 2 * w + rail, rail),
            bottom = fraction(metal, x, y + h - rail, 2 * w + rail, rail);
          if (Math.min(top, bottom) < 0.28) continue;
          const score =
            (left + right + divider + side1 + side2 + top + bottom) / 7;
          if (score >= 0.58 && score > best) {
            best = score;
            match = {
              x: x / width,
              y: y / height,
              w: (2 * w + rail) / width,
              h: h / height,
              score,
            };
          }
        }
      }
    }
  }
  return match;
}

// Only show a result after inspecting pixels. Keep the original aspect ratio
// so the highlighted area stays aligned with the two panels.
export async function inspectPhoto(src) {
  const image = new Image();
  image.crossOrigin = "anonymous";
  image.referrerPolicy = "no-referrer";
  image.alt = "Possible pair of corral panels";
  image.src = src;
  let timer;
  try {
    await Promise.race([
      image.decode(),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(Error("Image timeout")), 10000);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
  const scale = Math.min(
    1,
    480 / image.naturalWidth,
    360 / image.naturalHeight,
  );
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.naturalWidth * scale);
  canvas.height = Math.round(image.naturalHeight * scale);
  const ctx = canvas.getContext("2d");
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  const box = findPanels(ctx.getImageData(0, 0, canvas.width, canvas.height));
  if (!box) return null;
  const result = document.createElement("span"),
    outline = document.createElement("span");
  result.className = "detected";
  Object.assign(outline.style, {
    left: box.x * 100 + "%",
    top: box.y * 100 + "%",
    width: box.w * 100 + "%",
    height: box.h * 100 + "%",
  });
  result.append(image, outline);
  return result;
}
