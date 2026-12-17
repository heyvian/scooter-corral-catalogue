import express from "express";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const path = "/scooter-corral-catalogue/";
const app = express();
app.use(path, express.static("dist"));
const server = app.listen(3185, "127.0.0.1");
const b = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const p = await b.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
  });
  p.setDefaultTimeout(18000);
  p.on("pageerror", (e) => console.log(e.message));
  p.on("console", (msg) => {
    if (msg.type() === "error") console.log(msg.text().slice(0, 200));
  });
  await p.goto(process.argv[2] || "http://127.0.0.1:3185" + path, {
    waitUntil: "domcontentloaded",
  });
  await p.waitForTimeout(3500);
  console.log(await p.textContent("#count"), await p.textContent("#pilotNote"));
  await p.locator(".stop").first().click();
  await p.click("#imagery");
  assert.match(
    await p.locator(".photoLinks a").first().getAttribute("href"),
    /viewpoint=51/,
  );
  await p.waitForFunction(
    () =>
      !document.getElementById("matches").textContent.includes("Looking for"),
  );
  await p.waitForTimeout(2500);
  console.log((await p.textContent("#matches")).slice(0, 550));
  const photos = await p
    .locator("#matches img")
    .evaluateAll((imgs) => imgs.filter((i) => i.naturalWidth > 0).length);
  console.log(photos, "photos loaded");
  assert.ok(photos);
  await p.click("#close");
  await p.click("#record");
  await p.fill("input[name=title]", "Local test");
  await p.check("[name=consent]");
  await p.click("#submit");
  await p.reload({ waitUntil: "domcontentloaded" });
  await p.click("#gallery");
  await p.waitForSelector("#results .card strong");
  assert.equal(await p.textContent("#results strong"), "Local test");
  console.log("Local catalogue persisted");
} finally {
  await b.close();
  server.close();
}
