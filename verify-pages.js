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
      !/Looking for|Checking photos/.test(
        document.getElementById("matches").textContent,
      ),
  );
  console.log(await p.textContent("#matches"));
  assert.ok(
    await p
      .locator("#matches img")
      .evaluateAll((imgs) =>
        imgs.every((i) => i.naturalWidth > 0 && i.closest(".detected")),
      ),
  );
  if (process.env.REFERENCE_DIR) {
    for (const name of ["city", 0, 1, 2, 3, 4, 5, 6, 7, 8, 9]) {
      await p.setInputFiles(
        "#scanFile",
        process.env.REFERENCE_DIR + "/" + name + ".jpg",
      );
      await p.waitForFunction(
        () => !document.getElementById("scanPhoto").disabled,
      );
      const result = await p.textContent("#scanResult");
      console.log(name, result);
      assert.match(result, name === "city" ? /Possible corral/ : /No clear/);
    }
  }
  await p.click("#close");
  await p.click("#record");
  await p.fill("input[name=title]", "Local test");
  await p.check("[name=consent]");
  await p.click("#submit");
  await p.waitForSelector("dialog", { state: "hidden" });
  await p.reload({ waitUntil: "domcontentloaded" });
  await p.click("#gallery");
  await p.waitForSelector("#results .card strong");
  assert.equal(await p.textContent("#results strong"), "Local test");
  console.log("Local catalogue persisted");
  await p.click("#explore");
  await p.click("#fieldLink");
  await p.fill("#connect input", "https://example.com");
  await p.click("#connect button");
  assert.match(await p.textContent("#invalid"), /preview URL/);
  const host = "sample--3000--preview.chatgpt.site";
  const popup = p.waitForEvent("popup");
  const ctx = p.context();
  // Exercise the real private server through a test browser origin, without
  // using the Cloud gateway or the user's personal browser session.
  const serverUrl = "http://127.0.0.1:3000";
  const live = await (await fetch(serverUrl + "/feeds")).json();
  const total = live.reduce((sum, f) => sum + f.pins.length, 0);
  assert.ok(total > 0);
  await ctx.route("https://" + host + "/**", async (r) => {
    const path = new URL(r.request().url()).pathname;
    if (
      ![
        "/connect.js",
        "/connect.html",
        "/feeds",
        "/style.css",
        "/font.woff2",
      ].includes(path)
    )
      return r.abort();
    const response = await r.fetch({ url: serverUrl + path });
    if (!process.argv[2] && path === "/connect.js") {
      const body = (await response.text()).replace(
        "https://heyvian.github.io",
        "http://127.0.0.1:3185",
      );
      return r.fulfill({ response, body });
    }
    return r.fulfill({ response });
  });
  await p.fill("#connect input", "https://" + host + "/");
  await p.click("#connect button");
  const privatePage = await popup;
  privatePage.on("pageerror", (e) => console.error(e.message));
  privatePage.on("console", (msg) => console.log(msg.text().slice(0, 100)));
  await privatePage.click("#allow", { timeout: 8000 });
  await p.waitForFunction(
    () => document.querySelector("#fieldLink").textContent === "Disconnect",
  );
  await p.waitForFunction(
    (n) => document.querySelectorAll("#list .stop").length >= n,
    total,
  );
  const listed = await p
    .locator("#list .stop")
    .filter({ hasText: "Listed" })
    .count();
  assert.equal(listed, total);
  console.log(listed, "operator listings shown in Pages tab");
  await p.click("#fieldLink");
  await p.waitForFunction(
    () => document.querySelectorAll("#list .stop").length === 5,
  );
  console.log("Disconnect restored pilot intersections");
  await privatePage.close();
} finally {
  await b.close();
  server.close();
}
