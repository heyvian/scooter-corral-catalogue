import { chromium } from "playwright-core";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import http from "node:http";
const srv = http
  .createServer((req, res) => {
    let path = req.url.split("?")[0].slice(1) || "index.html";
    if (!/^[\w./-]+$/.test(path) || path.includes("..")) return res.end();
    try {
      res.setHeader(
        "Content-Type",
        path.endsWith(".js")
          ? "text/javascript"
          : path.endsWith(".css")
            ? "text/css"
            : path.endsWith(".html")
              ? "text/html"
              : "application/octet-stream",
      );
      res.end(readFileSync("dist/" + path));
    } catch {
      res.writeHead(404).end();
    }
  })
  .listen(3188, "127.0.0.1");
let browser;
try {
  browser = await chromium.launch({
    executablePath: "/usr/bin/chromium",
    args: ["--no-sandbox"],
  });
  const p = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    serviceWorkers: "block",
  });
  p.setDefaultTimeout(12500);
  p.on("pageerror", (e) => console.error(e.message));
  p.on("requestfailed", (r) =>
    console.log(r.url().slice(0, 80), r.failure().errorText),
  );
  const sharp = (await import("sharp")).default,
    QR = (await import("qrcode")).default;
  const qr = await QR.toBuffer("Artist: Test Muralist", { scale: 3 });
  const jpg = await sharp({
    create: { width: 4000, height: 3000, channels: 3, background: "grey" },
  })
    .composite([{ input: qr, left: 3550, top: 2700 }])
    .withExif({
      IFD3: {
        GPSLatitudeRef: "N",
        GPSLatitude: "51/1 2/1 20/1",
        GPSLongitudeRef: "W",
        GPSLongitude: "114/1 5/1 0/1",
      },
    })
    .jpeg({ quality: 95 })
    .toBuffer();
  await p.goto(process.argv[2] || "http://127.0.0.1:3188/", {
    waitUntil: "domcontentloaded",
  });
  await p.locator(".stop.visited").first().click();
  await p.click("#record");
  await p.setInputFiles("#originalFiles", {
    name: "test.jpg",
    mimeType: "image/jpeg",
    buffer: jpg,
  });
  await p.waitForFunction(() => !document.getElementById("submit").disabled);
  const message = await p.innerText("#checks");
  console.log(message);
  assert(message.includes("51.038889, -114.083333"));
  assert.equal(await p.inputValue('[name="artist"]'), "Test Muralist");
  await p.click("#checks button");
  assert.equal(await p.inputValue('[name="lat"]'), "51.038889");
  await p.setInputFiles("#qrInput", {
    name: "qr.png",
    mimeType: "image/png",
    buffer: qr,
  });
  await p.waitForFunction(() => !document.getElementById("submit").disabled);
  assert((await p.innerText("#qrResult")).includes("Test Muralist"));
  assert.equal(await p.locator("#previews img").count(), 1);
  const xmp = await sharp(qr)
    .withXmp(
      '<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description xmlns:exif="http://ns.adobe.com/exif/1.0/" exif:GPSLatitude="51,2.4N" exif:GPSLongitude="114,4.8W"/></rdf:RDF></x:xmpmeta>',
    )
    .jpeg()
    .toBuffer();
  await p.setInputFiles("#files", [
    { name: "testxmp.jpg", mimeType: "image/jpeg", buffer: xmp },
    { name: "qr.png", mimeType: "image/png", buffer: qr },
  ]);
  await p.waitForFunction(() => !document.getElementById("submit").disabled);
  const text = await p.innerText("#checks");
  console.log(text);
  assert(text.includes("51.040000, -114.080000") && text.includes("No GPS"));
} finally {
  await browser?.close();
  srv.close();
}
