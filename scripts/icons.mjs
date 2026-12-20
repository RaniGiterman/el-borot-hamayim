// Generates PWA / Apple icons from the brand mark (no external assets).
import { Resvg } from "@resvg/resvg-js";
import fs from "node:fs";
fs.mkdirSync("public/icons", { recursive: true });
const mark = (pad) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
<rect width="512" height="512" fill="#293E43"/>
<g transform="translate(${pad} ${pad}) scale(${(512 - 2 * pad) / 64})">
<path d="M32 6.5c13.6 0 25 10.9 25 25.3 0 14.2-11 25.7-25 25.7S7 46.3 7 32.1C7 17.7 18.4 6.5 32 6.5Z" fill="none" stroke="#DBC39D" stroke-opacity=".35" stroke-width="1.3"/>
<path d="M32.6 13c10.5.3 18.4 8.6 18.2 19.1-.2 10.4-8.6 18.7-19 18.5-10.2-.2-17.9-8.9-17.6-19.1.3-10.3 8.2-18.8 18.4-18.5Z" fill="none" stroke="#DBC39D" stroke-opacity=".55" stroke-width="1.3"/>
<path d="M31.6 19.6c7.2-.3 12.9 5.3 12.8 12.6 0 7-5.6 12.3-12.6 12.2-6.9-.1-12.2-5.7-12-12.5.2-6.6 5.3-12 11.8-12.3Z" fill="none" stroke="#DBC39D" stroke-opacity=".8" stroke-width="1.3"/>
<ellipse cx="32" cy="32.2" rx="6.2" ry="5.8" fill="#DBC39D"/>
<path d="M14 58c4-6 4.5-10.5 9.5-13.5 4.5-2.7 6.8-6.2 8.5-12.3" fill="none" stroke="#DA525D" stroke-width="3.2" stroke-linecap="round"/>
</g></svg>`;
const out = (svg, size, file) => fs.writeFileSync(file, new Resvg(svg, { fitTo: { mode: "width", value: size } }).render().asPng());
out(mark(20), 192, "public/icons/icon-192.png");
out(mark(20), 512, "public/icons/icon-512.png");
out(mark(88), 512, "public/icons/maskable-512.png");
out(mark(28), 180, "public/icons/apple-touch-icon.png");
fs.writeFileSync("public/icons/icon.svg", mark(20));
console.log("icons ok");
