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
  const listings = p.waitForResponse((r) => r.url().endsWith("/listings"));
  await p.goto(process.argv[2] || "http://127.0.0.1:3188/", {
    waitUntil: "domcontentloaded",
  });
  const response = await listings;
  assert.equal(response.request().headers()["x-scout-key"], undefined);
  const feeds = await response.json();
  const total = feeds.flatMap((f) => f.pins).length;
  assert(total > 0);
  await p.waitForSelector(".stop.visited");
  const count = await p.locator(".stop").count();
  console.log({
    count,
    total,
    visited: await p.locator(".stop.visited").count(),
    text: await p.innerText("#pilotNote"),
  });
  assert(count >= total);
  assert.equal(
    await p
      .locator(".stop.visited")
      .filter({ hasText: /15 Ave .* 8 St SW/ })
      .count(),
    2,
  );
  await p.locator(".stop").filter({ hasText: "Listed" }).first().click();
  await p.click("#record");
  assert(await p.isHidden("#accessKey"));
  await p.setInputFiles("#files", {
    name: "test.png",
    mimeType: "image/png",
    buffer: await (await import("qrcode")).default.toBuffer("test"),
  });
  await p.waitForSelector("#accessKey");
  assert(await p.locator("#accessKey").evaluate((e) => e.required));
  await p.click("#previews button");
  assert(await p.isHidden("#accessKey"));
  console.log("Photo-only key requirement passed");
} finally {
  await browser?.close();
  srv.close();
}
