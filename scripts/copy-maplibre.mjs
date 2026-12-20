// MapLibre v6 runs its worker as a separate ES module; ship it as a static asset.
import fs from "node:fs";
const src = "node_modules/maplibre-gl/dist", dst = "public/maplibre";
fs.mkdirSync(dst, { recursive: true });
for (const f of ["maplibre-gl-worker.mjs", "maplibre-gl-shared.mjs"]) fs.copyFileSync(`${src}/${f}`, `${dst}/${f}`);
console.log("maplibre worker copied");
