import { buildSync } from "esbuild";
buildSync({
  entryPoints: ["scan-source.js"],
  bundle: true,
  minify: true,
  format: "esm",
  outfile: "public/scan.js",
});
import { mkdirSync, copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
const root = "dist/";
const revision = (file) =>
  createHash("sha256")
    .update(readFileSync(root + file))
    .digest("hex")
    .slice(0, 12);
const versioned = (file) => "./" + file + "?v=" + revision(file);
mkdirSync(root + "leaflet", { recursive: true });
for (const file of [
  "app.js",
  "community.js",
  "scan.js",
  "core.js",
  "imagery.js",
  "recognition.js",
  "pages.js",
  "style.css",
  "sw.js",
  "sky.svg",
]) {
  copyFileSync("public/" + file, root + file);
}
for (const name of ["leaflet.js", "leaflet.css"])
  copyFileSync("node_modules/leaflet/dist/" + name, root + "leaflet/" + name);
copyFileSync("node_modules/lucide/dist/umd/lucide.min.js", root + "icons.js");
copyFileSync(
  "node_modules/@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2",
  root + "font.woff2",
);
for (const [dep, file] of [
  ["leaflet", "leaflet"],
  ["lucide", "lucide"],
  ["@fontsource-variable/manrope", "manrope"],
])
  copyFileSync(
    "node_modules/" + dep + "/LICENSE",
    root + file + "-LICENSE.txt",
  );
// New asset URLs bypass cached modules from earlier Pages deployments.
const app = readFileSync(root + "app.js", "utf8").replace(
  /"\.\/([\w-]+\.js)"/g,
  (match, file) => (file === "sw.js" ? match : JSON.stringify(versioned(file))),
);
writeFileSync(root + "app.js", app);
const html = readFileSync("public/index.html", "utf8")
  .replace('<html lang="en">', '<html lang="en" data-pages>')
  .replace("./app.js", versioned("app.js"))
  .replace("./style.css", versioned("style.css"));
for (const page of ["index.html", "move.html"])
  writeFileSync(root + page, html);
writeFileSync(root + ".nojekyll", "");
const sw = readFileSync("public/sw.js", "utf8")
  .replace('"/",', '"/", "/index.html", "/move.html",')
  .replace(
    "corral-scout-18",
    "corral-scout-18" + parseInt(revision("index.html"), 16),
  );
writeFileSync(root + "sw.js", sw);
