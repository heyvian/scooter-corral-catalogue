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
  const url = process.argv[2] || "http://127.0.0.1:3188/";
  await p.goto(url, { waitUntil: "domcontentloaded" });
  await p.waitForSelector(".stop.visited");
  for (const width of [320, 375, 440, 780, 1024]) {
    await p.setViewportSize({ width, height: 860 });
    const a = await p.locator("#mapMove").boundingBox(),
      b = await p.locator("#map .baseSwitch").boundingBox();
    console.log(width, Math.round(b.x - a.x - a.width));
    assert(a.x + a.width <= b.x);
  }
  await p.setViewportSize({ width: 440, height: 860 });
  await p.tap("#map .baseSwitch button:last-child");
  const loaded = async (id) =>
    p.waitForFunction(
      (id) =>
        Array.from(document.querySelectorAll(id + " img.leaflet-tile")).some(
          (t) => t.src.includes("arcgisonline") && t.naturalWidth > 0,
        ),
      id,
    );
  await loaded("#map");
  await p.tap("#mapMove");
  await p
    .locator("#pinChoices button")
    .filter({ hasText: "Pencil sketches" })
    .first()
    .tap();
  await loaded("#pinEditor");
  await p.waitForTimeout(700);
  await p.screenshot({ path: "/tmp/sat-phone.png" });
  const coords = await p.innerText("#pinPosition");
  await p.tap("#pinEditor .baseSwitch button:first-child");
  assert.equal(coords, await p.innerText("#pinPosition"));
  await p.tap("#close");
  await p.goto(url + "move.html?site=spot-field-6f5989e1fc84889aa3c9c91e", {
    waitUntil: "domcontentloaded",
  });
  await p.waitForSelector("#pinEditor");
  console.log(await p.innerText("#modal strong"));
} finally {
  await browser?.close();
  srv.close();
}
