// Gives every deployment its own service-worker cache name, so a new build replaces old shells and data.
import { readFileSync, writeFileSync } from "node:fs";
const id = (process.env.VERCEL_GIT_COMMIT_SHA || process.env.BUILD_ID || String(Date.now())).slice(0, 10);
const p = new URL("../public/sw.js", import.meta.url);
const s = readFileSync(p, "utf8").replace(/const V = "ebh-[^"]*";/, `const V = "ebh-${id}";`);
writeFileSync(p, s);
console.log(`[sw] cache ebh-${id}`);
