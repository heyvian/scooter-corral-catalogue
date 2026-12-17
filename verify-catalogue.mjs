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
  await p.goto((process.argv[2] || "http://127.0.0.1:3188/") + "#catalogue", {
    waitUntil: "domcontentloaded",
  });
  await p.waitForSelector("#results img");
  const cards = p.locator("#results .card");
  const titles = await cards.locator("strong").allTextContents();
  console.log(titles);
  assert.equal(titles.length, new Set(titles).size);
  assert(titles.length >= 6);
  await p.fill("#query", "torn-paper");
  assert.equal(await cards.count(), 1);
  assert.equal(await cards.locator("img").count(), 1);
  await cards.first().click();
  assert((await p.locator("#modal section img").count()) >= 5);
  await p.click("#close");
  await p.click("#explore");
  await p.locator(".stop.visited").first().click();
  await p.waitForTimeout(700);
  const pos = () => p.locator("#map .pin.focus").boundingBox();
  const before = await pos();
  assert(before);
  await p.click("#map .baseSwitch button:last-child");
  await p.waitForTimeout(500);
  assert.deepEqual(await pos(), before);
  await p.mouse.move(175, 240);
  await p.mouse.down();
  await p.mouse.move(460, 245, { steps: 15 });
  await p.mouse.up();
  await p.click("#returnToPin");
  await p.waitForSelector("#returnToPin", { state: "hidden" });
  console.log("Catalogue, search, marker alignment and recenter passed");
} finally {
  await browser?.close();
  srv.close();
}
