import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import sharp from "sharp";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const click = (id) => page.click("#" + id),
    count = () => page.locator(".stop").count();
  const response = page.waitForResponse((r) => r.url().endsWith("/feeds"));
  await page.goto("http://localhost:3000/?field", {
    waitUntil: "domcontentloaded",
  });
  const feeds = await (await response).json();
  const items = feeds.flatMap((f) => f.pins);
  assert.ok(items.length > 0);
  await page.waitForSelector(".stop");
  await page.waitForTimeout(900);
  assert.equal(await count(), items.length);
  const drawn = await page
    .locator("#map .leaflet-marker-icon")
    .evaluateAll((ms) =>
      ms.reduce((sum, m) => sum + Number(m.textContent || 1), 0),
    );
  assert.equal(drawn, items.length);
  console.log(items.length, "stops in list and map");
  if (process.env.CAPTURE) await page.screenshot({ path: "../field-view.png" });
  await click("filters");
  await page.check("#central");
  await click("apply");
  assert.equal(await count(), items.filter((i) => i.central).length);
  await click("filters");
  await page.uncheck("#central");
  await click("apply");
  await page.locator(".stop").first().click();
  if (process.env.CAPTURE)
    await page.screenshot({ path: "../field-detail.png" });
  await click("miss");
  await click("missing");
  assert.equal(await count(), 1);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector(".stop");
  await click("missing");
  assert.equal(await count(), 1);
  await page.locator(".stop").first().click();
  await click("revisit");
  await click("dismiss");
  await click("new");
  assert.equal(await count(), items.length);
  await page.locator(".stop").first().click();
  await click("record");
  const buffer = await sharp({
    create: { width: 120, height: 90, channels: 3, background: "orange" },
  })
    .jpeg()
    .toBuffer();
  await page.setInputFiles("#files", {
    name: "test.jpg",
    mimeType: "image/jpeg",
    buffer,
  });
  await page.waitForSelector("#previews img");
  await page.fill("[name=title]", "Observed site");
  await page.fill("[name=description]", "Sunset");
  await page.check("[name=consent]");
  await click("submit");
  await page.waitForSelector("dialog", { state: "hidden" });
  await click("gallery");
  await page.waitForSelector("#results img");
  assert.equal(await page.textContent("#results strong"), "Observed site");
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector(".stop");
  assert.equal(await count(), items.length);
  await click("done");
  assert.equal(await count(), 1);
  await click("log");
  await page.waitForSelector("#undo");
  assert.match(await page.textContent("#page"), /Couldn’t find corral/);
  assert.deepEqual(errors, []);
  await click("explore");
  await click("all");
  await click("add");
  await page.locator("#map").click({ position: { x: 175, y: 167 } });
  await click("miss");
  await page.fill("[name=street]", "Field lead");
  await page.click("#leadForm button");
  await page.waitForFunction(
    (expected) => document.querySelectorAll(".stop").length === expected,
    items.length + 1,
  );
  await page.fill("#search", "Suspected");
  assert.equal(await count(), 1);
  console.log(
    "Central filter, missed, revisit, saved photo, personal catalogue and reload passed",
  );
} finally {
  await browser.close();
}
