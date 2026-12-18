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
    serviceWorkers: "allow",
  });
  p.setDefaultTimeout(12500);
  p.on("pageerror", (e) => console.error(e.message));
  const sharp = (await import("sharp")).default;
  const { createHash } = await import("node:crypto");
  const pin = {
    provider: "Test",
    station_id: "example",
    title: "Example",
    lat: 51,
    lon: -114,
  };
  const saved = "b".repeat(64);
  const sent = [];
  await p.route("https://**/*", (r) => {
    const path = new URL(r.request().url()).pathname;
    if (path === "/listings")
      return r.fulfill({
        json: [{ provider: "Test", pins: [pin], updated: Date.now() / 1000 }],
      });
    if (path === "/submit") {
      const body = r.request().postData(),
        d = JSON.parse(body);
      sent.push(body);
      if (sent.length === 1) return r.abort();
      return r.fulfill({
        json: {
          state: "public",
          uploadKey: saved,
          receipt: createHash("sha256").update(body).digest("hex"),
          id: d.id,
          count: d.photos.length,
        },
      });
    }
    return r.fulfill({ json: [] });
  });
  await p.goto("http://127.0.0.1:3188/index.html");
  await p.waitForSelector(".stop");
  await p.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await p.click("#log");
  await p.click("#bulk");
  const make = async (background) => ({
    name: background + ".jpg",
    mimeType: "image/jpeg",
    buffer: await sharp({
      create: { width: 140, height: 110, channels: 3, background },
    })
      .jpeg()
      .toBuffer(),
  });
  await p.setInputFiles(
    "#files",
    await Promise.all(["red", "blue", "red"].map(make)),
  );
  await p.waitForSelector("#sendWalk:enabled");
  assert.equal(await p.locator("#choices select").count(), 2);
  for (const x of await p.locator("#choices select").all())
    await x.selectOption("0");
  await p.fill("#accessKey", "a".repeat(64));
  await p.click("#sendWalk");
  await p.waitForSelector("dialog h2:has-text('confirmed')");
  assert.equal(JSON.parse(sent[0]).photos.length, 2);
  await p.context().setOffline(true);
  await p.reload({ waitUntil: "domcontentloaded" });
  await p.click("#log");
  await p.click("[data-d]");
  assert.equal(await p.locator("#previews img").count(), 2);
  assert.equal(await p.inputValue("#accessKey"), "");
  await p.context().setOffline(false);
  await p.fill("#accessKey", "a".repeat(64));
  await p.click("#submit");
  await p.waitForSelector("#visit", { state: "hidden" });
  assert.ok(sent[0] === sent[1], "retry changed the submission");
  await p.reload({ waitUntil: "domcontentloaded" });
  await p.click("#log");
  await p.click("#bulk");
  assert.equal(await p.inputValue("#accessKey"), saved);
  await p.click("#close");
  await p.click("#admin");
  assert.equal(await p.inputValue("#accessKey"), "");
  await p.click("#forget");
  await p.click("#close");
  await p.reload({ waitUntil: "domcontentloaded" });
  await p.click("#log");
  await p.click("#bulk");
  assert.equal(await p.inputValue("#accessKey"), "");
  console.log(
    "Saved upload credential survives reload, stays out of owner form, and can be forgotten",
  );
  console.log(
    "Walk grouping, deduplication, interrupted reply, offline restart and identical retry passed",
  );
} finally {
  await browser?.close();
  srv.close();
}
