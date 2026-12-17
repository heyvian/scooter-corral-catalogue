import express from "express";
import { rateLimit } from "express-rate-limit";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { randomUUID, timingSafeEqual, createHash } from "node:crypto";
import sharp from "sharp";
import { source, valid } from "./feeds.js";
const {
  DATA_DIR = "data",
  CURATOR_KEY,
  PORT = 3000,
  FIELD_MODE,
  ROUTER = "https://valhalla1.openstreetmap.de",
} = process.env;
mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
const db = new DatabaseSync(DATA_DIR + "/catalogue.sqlite");
db.exec(`PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS sites(id TEXT PRIMARY KEY,title TEXT,area TEXT,lat REAL,lon REAL);
CREATE TABLE IF NOT EXISTS works(id TEXT PRIMARY KEY,site TEXT,artists TEXT,evidence TEXT);
CREATE TABLE IF NOT EXISTS visits(id TEXT PRIMARY KEY, payload TEXT,state TEXT DEFAULT 'pending',work TEXT);
CREATE TABLE IF NOT EXISTS photos(id TEXT PRIMARY KEY,visit TEXT,full BLOB,thumb BLOB);
CREATE TABLE IF NOT EXISTS artists(id INTEGER PRIMARY KEY,name TEXT UNIQUE);
CREATE TABLE IF NOT EXISTS credits(work TEXT,artist INTEGER,evidence TEXT,PRIMARY KEY(work,artist));
CREATE TABLE IF NOT EXISTS reports(id TEXT PRIMARY KEY,message TEXT);`);
const sql = (q) => db.prepare(q);
function transaction(fn) {
  db.exec("BEGIN IMMEDIATE");
  try {
    fn();
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
function updateCredits(work, artists, evidence) {
  sql("UPDATE works SET artists=?,evidence=? WHERE id=?").run(
    artists,
    evidence,
    work,
  );
  sql("DELETE FROM credits WHERE work=?").run(work);
  for (const name of artists
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean)) {
    sql("INSERT OR IGNORE INTO artists(name) VALUES(?)").run(name);
    sql(
      "INSERT OR IGNORE INTO credits SELECT ?,id,? FROM artists WHERE name=?",
    ).run(work, evidence, name);
  }
}
const app = express(),
  feeds = ["Lime", "Bird"].map((p) => source(p));
app.disable("x-powered-by");
app.use((req, res, next) => {
  res.set({
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Content-Security-Policy":
      "default-src 'self'; img-src 'self' https://corral-scout-yyc.roancastle1.chatgpt.site blob: data: https://tile.openstreetmap.org https://server.arcgisonline.com https://cdn.kartaview.org https://thumb.wikimedia.org https://upload.wikimedia.org; connect-src 'self' https://corral-scout-yyc.roancastle1.chatgpt.site https://commons.wikimedia.org https://api.kartaview.org; style-src 'self' 'unsafe-inline'; frame-ancestors 'self'",
  });
  if (req.method === "POST" && !req.is("application/json"))
    return res.sendStatus(415);
  next();
});
app.use(express.static("public"));
app.use("/leaflet", express.static("node_modules/leaflet/dist"));
app.get("/icons.js", (q, r) =>
  r.sendFile("node_modules/lucide/dist/umd/lucide.min.js", { root: "." }),
);
app.get("/font.woff2", (q, r) =>
  r.sendFile(
    "node_modules/@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2",
    { root: "." },
  ),
);
app.get("/feeds", async (q, r) =>
  r.json(
    FIELD_MODE === "private" ? await Promise.all(feeds.map((f) => f())) : [],
  ),
);
const limit = (n) => rateLimit({ windowMs: 60000, limit: n });
app.post("/walk", limit(40), express.json(), async (q, r) => {
  const { origin, targets } = q.body;
  if (
    !origin ||
    !valid(origin) ||
    !Array.isArray(targets) ||
    !targets.length ||
    targets.length > 40 ||
    !targets.every((t) => t && valid(t))
  )
    return r.sendStatus(400);
  const point = ({ lat, lon }) => ({ lat, lon }),
    single = targets.length === 1;
  const body = {
    costing: "pedestrian",
    units: "kilometers",
    ...(single
      ? { locations: [origin, ...targets].map(point) }
      : { sources: [point(origin)], targets: targets.map(point) }),
  };
  try {
    const res = await fetch(
      ROUTER + (single ? "/route" : "/sources_to_targets"),
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "User-Agent": "CalgaryCorralScout/1.0",
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(11000),
      },
    );
    const data = await res.json();
    if (!res.ok) return r.sendStatus(503);
    r.json(
      single ? data.trip : data.sources_to_targets[0].map((x) => x.distance),
    );
  } catch {
    r.sendStatus(503);
  }
});
const digest = (x) => createHash("sha256").update(x).digest();
function auth(q, r, next) {
  if (
    !CURATOR_KEY ||
    !timingSafeEqual(
      digest(q.headers.authorization || ""),
      digest("Bearer " + CURATOR_KEY),
    )
  )
    return r.sendStatus(401);
  next();
}
const images = (id) =>
  sql("SELECT id FROM photos WHERE visit=?")
    .all(id)
    .map((p) => p.id);
app.get("/catalogue", (q, r) => {
  const rows = sql(`SELECT v.id,v.payload,v.work,w.artists,
 min(json_extract(v.payload,'$.date')) OVER(PARTITION BY v.work) firstSeen,
 max(json_extract(v.payload,'$.date')) OVER(PARTITION BY v.work) lastSeen,s.id site,s.title,s.area,s.lat,s.lon FROM visits v JOIN works w ON w.id=v.work JOIN sites s ON s.id=w.site WHERE state='approved' ORDER BY json_extract(payload,'$.date') DESC`).all();
  r.json(
    rows.map(({ payload, ...row }) => {
      const { date, status, description, credit } = JSON.parse(payload);
      return {
        ...row,
        date,
        status,
        description,
        credit,
        photos: images(row.id),
      };
    }),
  );
});
function photo(q, r) {
  const p = sql(
    "SELECT " +
      (q.query.small ? "thumb" : "full") +
      " bytes,state FROM photos JOIN visits ON visit=visits.id WHERE photos.id=?",
  ).get(q.params.id);
  if (!p || (p.state !== "approved" && !q.path.startsWith("/admin/")))
    return r.sendStatus(404);
  r.type("image/webp").send(Buffer.from(p.bytes));
}
app.get("/photo/:id", photo);
const str = (s) => (typeof s === "string" ? s.trim().slice(0, 1000) : "");
app.post("/report", limit(6), express.json(), (q, r) => {
  const msg = str(q.body.message);
  if (!msg) return r.sendStatus(400);
  sql("INSERT INTO reports VALUES (?,?)").run(randomUUID(), msg);
  r.json(true);
});
app.post("/visit", limit(12), express.json({ limit: "34mb" }), async (q, r) => {
  const { id, lat, lon, photos, date, status } = q.body;
  if (
    !/^[a-f0-9-]{36}$/.test(id) ||
    !valid({ lat, lon }) ||
    !Array.isArray(photos) ||
    photos.length > 6 ||
    !/^\d{4}-\d\d-\d\d$/.test(date) ||
    !Number.isFinite(Date.parse(date)) ||
    ![
      "Artwork present",
      "No artwork",
      "Couldn’t find corral",
      "Removed or relocated",
    ].includes(status)
  )
    return r.sendStatus(400);
  if (sql("SELECT id FROM visits WHERE id=?").get(id)) return r.json(true);
  const data = { lat, lon, date, status };
  for (const field of [
    "title",
    "area",
    "notes",
    "artist",
    "description",
    "credit",
    "site",
    "work",
  ])
    data[field] = str(q.body[field]);
  if (
    !data.title ||
    q.body.consent !== true ||
    (photos.length && !data.description)
  )
    return r.sendStatus(400);
  const clean = [];
  try {
    for (const file of photos) {
      const bytes = Buffer.from(file, "base64");
      if (bytes.length > 5000000) throw Error();
      const img = sharp(bytes, { limitInputPixels: 50000000, failOn: "error" });
      const m = await img.metadata();
      if (
        !["webp", "jpeg", "png"].includes(m.format) ||
        m.pages > 1 ||
        Math.min(m.width, m.height) < 32
      )
        throw Error();
      const resize = (size) =>
        img
          .clone()
          .rotate()
          .resize(size, size, { fit: "inside", withoutEnlargement: true })
          .webp({ quality: 85 })
          .toBuffer();
      clean.push([await resize(2200), await resize(480)]);
    }
  } catch {
    return r.sendStatus(422);
  }
  transaction(() => {
    if (
      sql("INSERT OR IGNORE INTO visits(id,payload) VALUES (?,?)").run(
        id,
        JSON.stringify(data),
      ).changes
    )
      for (const pair of clean)
        sql("INSERT INTO photos VALUES (?,?,?,?)").run(
          randomUUID(),
          id,
          ...pair,
        );
  });
  r.json(true);
});
app.use("/admin", limit(120), auth, express.json());
app.get("/admin/photo/:id", photo);
app.get("/admin/queue", (q, r) =>
  r.json({
    reports: sql("SELECT * FROM reports").all(),
    visits: sql("SELECT * FROM visits WHERE state='pending'")
      .all()
      .map((v) => ({
        ...JSON.parse(v.payload),
        id: v.id,
        photos: images(v.id),
      })),
  }),
);
app.post("/admin/review", (q, r) => {
  const { id, decision, checked } = q.body;
  if (decision === "resolve") {
    sql("DELETE FROM reports WHERE id=?").run(id);
    return r.json(true);
  }
  if (decision === "hide") {
    sql("UPDATE visits SET state='hidden' WHERE id=?").run(id);
    return r.json(true);
  }
  const row = sql(
    "SELECT payload FROM visits WHERE id=? AND state='pending'",
  ).get(id);
  if (!row || checked !== true) return r.sendStatus(400);
  const v = JSON.parse(row.payload),
    site = str(q.body.site) || randomUUID(),
    work = str(q.body.work) || randomUUID(),
    artists = str(q.body.artists),
    evidence = str(q.body.evidence);
  const existing = sql("SELECT site FROM works WHERE id=?").get(work);
  if ((existing && existing.site !== site) || (artists && !evidence))
    return r.sendStatus(400);
  transaction(() => {
    sql("INSERT OR IGNORE INTO sites VALUES(?,?,?,?,?)").run(
      site,
      v.title,
      v.area,
      v.lat,
      v.lon,
    );
    if (q.body.correct)
      sql("UPDATE sites SET title=?,area=?,lat=?,lon=? WHERE id=?").run(
        v.title,
        v.area,
        v.lat,
        v.lon,
        site,
      );
    sql("INSERT OR IGNORE INTO works VALUES(?,?,?,?)").run(
      work,
      site,
      artists,
      evidence,
    );
    if (evidence)
      sql("UPDATE works SET artists=?, evidence=? WHERE id=?").run(
        artists,
        evidence,
        work,
      );
    sql("UPDATE visits SET state='approved',work=? WHERE id=?").run(work, id);
  });
  r.json(true);
});
app.post("/admin/credit", (q, r) => {
  const { work, artists, evidence } = q.body;
  if (!str(evidence)) return r.sendStatus(400);
  transaction(() => updateCredits(work, str(artists), str(evidence)));
  r.json(true);
});
app.use((e, q, r, next) => r.sendStatus(e.status || 500));
app.listen(+PORT, "0.0.0.0", (err) => {
  if (err) throw err;
  console.log("Listening on", PORT);
});
