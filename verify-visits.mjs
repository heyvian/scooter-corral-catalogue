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
  await p.route("**/submit", (r) =>
    r.fulfill({
      json: { state: "public" },
      headers: { "Access-Control-Allow-Origin": "*" },
    }),
  );
  await p.goto(process.argv[2] || "http://127.0.0.1:3188/", {
    waitUntil: "domcontentloaded",
  });
  await p.waitForSelector(".stop.visited");
  await p.tap("#mapMove");
  await p.waitForSelector("#pinChoices button");
  await p.tap("#close");
  const names = await p.locator(".stop.visited strong").allTextContents();
  const leads = await p.locator(".stop:not(.visited) strong").allTextContents();
  console.log(names, leads);
  assert(names.length >= 6);
  assert(
    !leads.includes("17 Ave + 6 St SW") && !leads.includes("17 Ave + 8 St SW"),
  );
  await p.locator(".stop.visited").first().click();
  assert(
    await p
      .locator("#moveStop")
      .evaluate((b) => b.getBoundingClientRect().bottom < innerHeight - 61),
  );
  await p.click("#moveStop");
  await p.waitForSelector("#pinEditor");
  await p.click("#close");
  await p.click("#dismiss");
  await p.click("#done");
  assert.equal(await p.locator(".stop").count(), names.length);
  await p.click("#log");
  await p.waitForSelector("#sharedVisits .card");
  assert((await p.locator("#sharedVisits .card").count()) >= names.length);
  console.log(await p.textContent("#sharedVisits h2"));
  await p.click("#moveFromLog");
  assert.equal(await p.locator("#pinChoices button").count(), names.length);
  await p.click("#close");
  await p.locator("#sharedVisits .card").first().click();
  await p.waitForSelector("#morePhotos");
  await p.click("#close");
  await p.click("#explore");
  await p.click("#filters");
  await p.check("#deviceOnly");
  await p.click("#apply");
  assert.equal(await p.locator(".stop.visited").count(), 0);
  await p.reload({ waitUntil: "domcontentloaded" });
  await p.waitForSelector(".stop.visited");
  assert.equal(await p.locator(".stop.visited").count(), names.length);
  await p.goto((process.argv[2] || "http://127.0.0.1:3188/") + "#move");
  await p.locator("#pinChoices button").first().click();
  await p.waitForSelector("#pinEditor");
  await p.click("#close");
  await p.click("#gallery");
  assert.equal(
    await p.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    ),
    0,
  );
  await p.click("#moveFromCatalogue");
  await p.waitForSelector("#pinChoices button");
  const address = process.argv[2] || "http://127.0.0.1:3188/";
  for (const size of [
    { width: 440, height: 860 },
    { width: 375, height: 667 },
  ]) {
    await p.setViewportSize(size);
    await p.goto(address + "move.html");
    await p
      .locator("#pinChoices button")
      .filter({ hasText: "Pencil sketches" })
      .first()
      .tap();
    await p.waitForSelector("#pinEditor");
    console.log(
      size.width,
      await p
        .locator("#savePin")
        .evaluate((b) => [b.getBoundingClientRect().bottom, innerHeight]),
    );
    if (size.width === 440) {
      await p.click("#close");
      await p
        .locator(".stop")
        .filter({ hasText: "Pencil sketches" })
        .first()
        .tap();
      await p.screenshot({ path: "/tmp/phone-pin.png" });
    }
  }
  console.log("Shared status, field log, private filter and reload passed");
} finally {
  await browser?.close();
  srv.close();
}
