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
  await p.click("#gallery");
  await p.waitForSelector("#results .card img");
  console.log("rows", await p.locator("#results .card").count());
  await p.locator("#results .card").first().click();
  let sent;
  await p.route("**/location", async (r) => {
    sent = r.request().postDataJSON();
    await r.fulfill({
      json: sent,
      headers: { "access-control-allow-origin": "*" },
    });
  });
  await p.click("#moveVisit");
  const pin = p.locator(".moveHandle");
  const b = await pin.boundingBox();
  const orig = await p.innerText("#pinPosition");
  assert.equal(
    await p.evaluate(
      () =>
        document.querySelector("dialog").scrollWidth -
        document.querySelector("dialog").clientWidth,
    ),
    0,
  );
  const client = await p.context().newCDPSession(p);
  const touch = (type, i) =>
    client.send("Input.dispatchTouchEvent", {
      type,
      touchPoints:
        type === "touchEnd"
          ? []
          : [{ x: b.x + 26 + i * 5, y: b.y + 26 + i * 2 }],
    });
  await touch("touchStart", 0);
  for (let i = 1; i <= 10; i++) await touch("touchMove", i);
  await touch("touchEnd", 10);
  await p.waitForTimeout(200);
  console.log("Dragged", orig, await p.innerText("#pinPosition"));
  assert.notEqual(await p.innerText("#pinPosition"), orig);
  await p.click("#resetPin");
  assert.equal(await p.innerText("#pinPosition"), orig);
  await p.tap("#pinEditor", { position: { x: 90, y: 140 } });
  await p.fill("#accessKey", "test");
  await p.click("#savePin");
  await p.waitForSelector("dialog", { state: "hidden" });
  assert(sent.site && Number.isFinite(sent.lat) && Number.isFinite(sent.lon));
  console.log("Touch drag, reset, tap and intercepted save passed");
} finally {
  await browser?.close();
  srv.close();
}
