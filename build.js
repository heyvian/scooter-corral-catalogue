import { buildSync } from "esbuild";
buildSync({
  entryPoints: ["scan-source.js"],
  bundle: true,
  minify: true,
  format: "esm",
  outfile: "public/scan.js",
});
import { mkdirSync, copyFileSync, readFileSync, writeFileSync } from "node:fs";
const root = "dist/";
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
writeFileSync(
  root + "index.html",
  readFileSync("public/index.html", "utf8").replace(
    '<html lang="en">',
    '<html lang="en" data-pages>',
  ),
);
writeFileSync(root + ".nojekyll", "");
