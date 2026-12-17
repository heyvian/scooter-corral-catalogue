import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import assert from "node:assert/strict";
import sharp from "sharp";
const dir = mkdtempSync("data-test-"),
  key = crypto.randomUUID(),
  url = "http://localhost:3197";
const server = spawn(process.execPath, ["server.js"], {
  env: {
    ...process.env,
    DATA_DIR: dir,
    PORT: 3197,
    CURATOR_KEY: key,
    FIELD_MODE: "",
  },
  stdio: ["ignore", "pipe", "inherit"],
});
let browser;
try {
  await Promise.race([
    once(server.stdout, "data"),
    once(server, "exit").then(() => {
      throw Error("Phone test server exited");
    }),
  ]);
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
    args: ["--no-sandbox"],
  });
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const p = await ctx.newPage();
  p.setDefaultTimeout(5000);
  p.on("pageerror", (e) => console.error(e));
  await ctx.route("https://tile.openstreetmap.org/**", (r) => r.abort());
  await ctx.route("**/feeds", (r) =>
    r.fulfill({
      json: [
        {
          provider: "Test",
          updated: Date.now() / 1000,
          pins: [1, 2].map((i) => ({
            id: "fixture" + i,
            title: "Street " + i,
            area: "Centre",
            lat: 51 + i * 0.001,
            lon: -114,
            provider: "Test",
          })),
        },
      ],
    }),
  );
  await ctx.route("**/walk", (r) =>
    r.fulfill({
      json:
        r.request().postDataJSON().targets.length === 1
          ? {
              summary: { length: 0.25, time: 180 },
              legs: [
                {
                  shape: "_k~g~A~fcyxEo}@?",
                  maneuvers: [
                    { instruction: "Head north", end_shape_index: 1 },
                  ],
                },
              ],
            }
          : [0.4, 0.25],
    }),
  );
  await p.addInitScript(() =>
    Object.defineProperty(navigator, "geolocation", {
      value: {
        watchPosition: (ok, fail) => {
          setTimeout(fail, 50);
          return 1;
        },
        clearWatch: () => {},
      },
    }),
  );
  const click = (id) => p.click("#" + id),
    fill = (name, value) => p.fill('[name="' + name + '"]', value);
  await p.goto(url);
  await p.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await click("nearest");
  await click("gps");
  await p.waitForSelector("#denied:not(:empty)");
  await fill("lat", "51");
  await fill("lon", "-114");
  await p.click("#coordinates button");
  await p.waitForSelector("#turn");
  assert.equal(await p.textContent("#detail h2"), "Street 2");
  await p.click("summary");
  await click("record");
  await ctx.setOffline(true);
  const buffer = await sharp({
    create: { width: 180, height: 150, channels: 3, background: "blue" },
  })
    .jpeg()
    .toBuffer();
  await p.setInputFiles("#snap", {
    name: "panel.jpg",
    mimeType: "image/jpeg",
    buffer,
  });
  await p.waitForSelector("#previews img");
  await fill("title", "Market Street NW");
  await fill("description", "Blue waves");
  await p.check("[name=consent]");
  assert.equal((await (await fetch(url + "/catalogue")).json()).length, 0);
  await click("close");
  await click("log");
  await p.getByText("Resume").click();
  await p.waitForSelector("#previews img");
  await p.check("[name=consent]");
  await click("submit");
  await p.waitForSelector("dialog", { state: "hidden" });
  await p.waitForFunction(
    () => document.querySelector("#detail h2")?.textContent === "Street 1",
  );
  await p.reload();
  await click("log");
  await p
    .getByText(/pending$/i)
    .first()
    .waitFor();
  assert.equal((await (await fetch(url + "/catalogue")).json()).length, 0);
  await ctx.setOffline(false);
  await click("retry");
  await p
    .getByText(/ · synced/)
    .first()
    .waitFor();
  const auth = { Authorization: "Bearer " + key };
  const queue = async () =>
    (await (await fetch(url + "/admin/queue", { headers: auth })).json())
      .visits;
  const [v] = await queue();
  assert.equal((await fetch(url + "/admin/queue")).status, 401);
  assert.equal((await fetch(url + "/photo/" + v.photos[0])).status, 404);
  const post = (path, body) =>
    fetch(url + path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  assert.equal(
    (await post("/admin/review", { id: v.id, checked: true })).status,
    401,
  );
  assert.equal((await post("/visit", v)).status, 200);
  assert.equal((await queue()).length, 1);
  await click("admin");
  await fill("key", key);
  await p.click("#login button");
  await p.waitForSelector("#pending img");
  await p.waitForFunction(
    () => !!document.querySelector("#pending form").onsubmit,
  );
  await p.check("#pending input[required]");
  await p.click("#pending .primary");
  await p.getByText("No pending visits").waitFor();
  await click("close");
  await click("gallery");
  await p.fill("#query", "waves");
  await p.click("#results button");
  await p.waitForSelector("#modal img");
  assert.match(await p.textContent("#modal"), /Unknown artist/);
  assert.equal(
    await p.evaluate(() => document.documentElement.scrollWidth),
    390,
  );
  console.log(
    "390×844 passed: GPS denial, walking route, offline capture, next stop, reload, sync, private images, duplicate submit, authorization, approval and search",
  );
} finally {
  await browser?.close();
  if (server.exitCode == null) {
    server.kill();
    await once(server, "exit");
  }
  rmSync(dir, { recursive: true, force: true });
}
