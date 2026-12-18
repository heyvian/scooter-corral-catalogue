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
  const { createHash } = await import("node:crypto");
  const stop = createHash("sha256").update("Test:example").digest("hex");
  const source = {
    id: "test",
    station_id: "example",
    provider: "Test",
    title: "Example pilot",
    lat: 51,
    lon: -114,
    area: "Calgary",
  };
  let visits = [];
  await p.route("**/listings", (r) =>
    r.fulfill({
      json: [{ provider: "Test", pins: [source], updated: Date.now() / 1000 }],
    }),
  );
  await p.route("**/catalogue", (r) => r.fulfill({ json: visits }));
  await p.route("**/photo-scout", (r) =>
    r.fulfill({
      json: [
        {
          stop,
          checked: Date.now(),
          match: {
            src: "./sky.svg",
            link: "https://kartaview.org/",
            date: "2026-06",
            author: "Test contributor",
            license: "CC BY-SA 4.0",
            metres: 5,
          },
        },
      ],
    }),
  );
  await p.goto(process.argv[2] || "http://127.0.0.1:3188/", {
    waitUntil: "domcontentloaded",
  });
  await p.waitForSelector(".stop");
  await p.click("#gallery");
  await p.waitForSelector("#scoutResults .scoutPreview");
  await p.click("#scoutResults button");
  await p.waitForSelector("#stopCheck .scoutPreview");
  assert.equal(await p.locator(".stop.visited").count(), 0);
  visits = [
    {
      id: "visit",
      work: "a",
      site: stop,
      title: "Documented stop",
      date: "2026-08-01",
      photos: ["test/image"],
      status: "Artwork present",
      lat: 51,
      lon: -114,
      area: "Calgary",
    },
  ];
  await p.click("#gallery");
  await p.waitForSelector("#results img");
  assert.equal(await p.locator("#scoutResults .scoutPreview").count(), 0);
  console.log(
    "Automatic photo on stop and catalogue, no false visit, contributor photo preferred",
  );
} finally {
  await browser?.close();
  srv.close();
}
