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
  await p.goto(process.argv[2] || "http://127.0.0.1:3188/", {
    waitUntil: "domcontentloaded",
  });
  await p.locator(".stop.visited").first().click();
  await p.tap("#streetView");
  await p.waitForFunction(
    () =>
      !document.querySelector("#streetResults").innerText.includes("Checking"),
  );
  console.log(await p.innerText("#streetResults"));
  assert.equal(
    await p
      .locator('#modal a[href*="map_action=pano"]:not([href*="pano="])')
      .count(),
    0,
  );
  assert(
    !new URL(await p.getAttribute("#streetManual a", "href")).searchParams.has(
      "map_action",
    ),
  );
  assert(
    await p
      .locator("#modal")
      .evaluate((m) => m.scrollWidth <= m.clientWidth + 1),
  );
  if (process.argv[3]) {
    await p.setInputFiles("#streetFile", process.argv[3]);
    await p.waitForSelector("#streetCheck .detected img");
    console.log(
      "sign detected",
      await p.locator("#streetCheck .detected span").boundingBox(),
    );
  }
  await p.tap("#streetVisit");
  await p.waitForSelector("#visit");
  await p.tap("#close");
  await p.tap("#gallery");
  await p.locator("#results .card").first().click();
  await p.route("**/street-view?*", (r) =>
    r.fulfill({
      json: {
        status: "ok",
        views: [
          { id: "old", lat: 51.04, lon: -114.08, date: "2023-07" },
          { id: "unknown", lat: 51.04, lon: -114.08 },
          { id: "older", lat: 51.04, lon: -114.08, date: "2025-09" },
          { id: "fixture", lat: 51.041, lon: -114.08, date: "2026-07" },
        ],
      },
    }),
  );
  await p.click("#siteStreetView");
  await p.waitForSelector("#streetResults a");
  assert(
    (await p.getAttribute("#streetResults a", "href")).includes("pano=fixture"),
  );
  assert.equal(await p.locator("#streetResults a").count(), 2);
  assert(
    !(await p.getAttribute("#streetResults a", "href")).includes("viewpoint"),
  );
  console.log(await p.innerText("#streetResults"));
  await p.click("#close");
  await p.click("#explore");
  await p.click("#imagery");
  assert.equal(
    await p.locator('.photoLinks a[href*="map_action=pano"]').count(),
    0,
  );
  await p.route("**/street-view?*", (r) =>
    r.fulfill({
      json: {
        status: "ok",
        views: [{ id: "old", date: "2023-01", lat: 51, lon: -114 }],
      },
    }),
  );
  await p.click("#nearbyStreet");
  await p.waitForSelector("#streetManual[open]");
  assert.equal(await p.locator("#streetResults a").count(), 0);
  console.log(
    "Map, visit, catalogue, nearby photos, date order and old-only results passed",
  );
} finally {
  await browser?.close();
  srv.close();
}
