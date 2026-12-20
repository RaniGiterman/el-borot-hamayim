"use client";
import { trimEnds } from "./geo";

export type CardFormat = "story" | "square";
export type CardTemplate = "landscape" | "route" | "passport";

export interface CardData {
  trailName: string;
  segmentsLine: string | null;
  date: string; // YYYY-MM-DD
  distanceKm: number | null;
  durationMin: number | null;
  elevationM: number | null;
  points: number | null;
  route: [number, number][][];
  /** True when the route is the user's own GPS track (start/end can reveal home). */
  routeIsTrack: boolean;
  /** Passport template: running totals (optional). */
  totalPoints?: number | null;
  trailsDone?: number | null;
}

export interface CardOptions {
  format: CardFormat;
  template?: CardTemplate;
  /** Required credit line when the background is a licensed photo. */
  photoCredit?: string | null;
  showDistance: boolean;
  showDuration: boolean;
  showElevation: boolean;
  showPoints: boolean;
  showRoute: boolean;
  hideEndpoints: boolean;
  photo: Blob | null;
}

const P = { paper: "#FAF8F4", ivory: "#DBC39D", sienna: "#DA525D", olive: "#788D65", slate: "#293E43", ink: "#1E2C30", mute: "#5A686C", spring: "#9BD5D4" };

export function heDate(d: string) {
  const [y, m, day] = d.split("-");
  return `${Number(day)}.${Number(m)}.${y}`;
}

function fmtDuration(min: number) {
  const h = Math.floor(min / 60),
    m = Math.round(min % 60);
  return h ? `${h}:${String(m).padStart(2, "0")}` : `${m}`;
}

async function ensureFonts() {
  if (typeof document === "undefined" || !document.fonts) return;
  await Promise.all([
    document.fonts.load('400 80px "Secular One"', "אבג"),
    document.fonts.load('700 40px "Assistant"', "אבג"),
    document.fonts.load('400 40px "Assistant"', "אבג"),
  ]).catch(() => {});
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = () => rej(new Error("image"));
    i.src = src;
  });
}

function drawRoute(ctx: CanvasRenderingContext2D, lines: [number, number][][], box: { x: number; y: number; w: number; h: number }, color: string, width: number) {
  const all = lines.flat();
  if (all.length < 2) return;
  const k = Math.cos(((all.reduce((a, p) => a + p[1], 0) / all.length) * Math.PI) / 180);
  const xs = all.map((p) => p[0] * k),
    ys = all.map((p) => p[1]);
  const minX = Math.min(...xs),
    maxX = Math.max(...xs),
    minY = Math.min(...ys),
    maxY = Math.max(...ys);
  const s = Math.min(box.w / (maxX - minX || 1e-6), box.h / (maxY - minY || 1e-6));
  const ox = box.x + (box.w - (maxX - minX) * s) / 2;
  const oy = box.y + (box.h - (maxY - minY) * s) / 2;
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  for (const l of lines) {
    ctx.beginPath();
    l.forEach(([lon, lat], i) => {
      const x = ox + (lon * k - minX) * s;
      const y = oy + (maxY - lat) * s;
      if (i) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    });
    ctx.stroke();
  }
  ctx.restore();
}

function drawMark(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, onDark: boolean) {
  ctx.save();
  ctx.fillStyle = onDark ? P.paper : P.slate;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = onDark ? P.slate : P.ivory;
  ctx.lineWidth = r * 0.045;
  [0.8, 0.6, 0.4].forEach((f, i) => {
    ctx.globalAlpha = 0.35 + i * 0.22;
    ctx.beginPath();
    ctx.arc(cx, cy, r * f, 0, Math.PI * 2);
    ctx.stroke();
  });
  ctx.globalAlpha = 1;
  ctx.fillStyle = onDark ? P.slate : P.ivory;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.19, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = P.sienna;
  ctx.lineWidth = r * 0.085;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.56, cy + r * 0.81);
  ctx.bezierCurveTo(cx - r * 0.3, cy + r * 0.4, cx - r * 0.1, cy + r * 0.45, cx, cy);
  ctx.stroke();
  ctx.restore();
}

function fitText(ctx: CanvasRenderingContext2D, text: string, font: (px: number) => string, maxW: number, start: number, min: number) {
  let px = start;
  ctx.font = font(px);
  while (px > min && ctx.measureText(text).width > maxW) {
    px -= 4;
    ctx.font = font(px);
  }
  return px;
}

export async function renderCard(data: CardData, o: CardOptions, backpackSvg: string): Promise<HTMLCanvasElement> {
  await ensureFonts();
  const W = 1080,
    H = o.format === "story" ? 1920 : 1080;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d")!;
  ctx.direction = "rtl";
  ctx.textAlign = "right";
  ctx.textBaseline = "alphabetic";

  const M = 84;
  const template = o.template ?? (o.photo ? "landscape" : "route");
  if (template === "passport") return drawPassport(c, ctx, data, o, backpackSvg);
  if (template === "route") o = { ...o, photo: null };
  const dark = !!o.photo;

  // Background
  if (o.photo) {
    const url = URL.createObjectURL(o.photo);
    try {
      const img = await loadImage(url);
      const s = Math.max(W / img.width, H / img.height);
      ctx.drawImage(img, (W - img.width * s) / 2, (H - img.height * s) / 2, img.width * s, img.height * s);
    } finally {
      URL.revokeObjectURL(url);
    }
    // legibility scrim: a calm slate wash, heavier where the text sits
    ctx.fillStyle = "rgba(31,42,46,0.28)";
    ctx.fillRect(0, 0, W, H);
    const g = ctx.createLinearGradient(0, H * 0.45, 0, H);
    g.addColorStop(0, "rgba(31,42,46,0)");
    g.addColorStop(1, "rgba(31,42,46,0.78)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  } else {
    ctx.fillStyle = P.paper;
    ctx.fillRect(0, 0, W, H);
    // faint topographic rings behind the route
    ctx.save();
    ctx.strokeStyle = "#EFE5D3";
    ctx.lineWidth = 2;
    for (let i = 1; i < 14; i++) {
      ctx.beginPath();
      ctx.ellipse(W * 0.62, H * 0.38, i * 46, i * 38, -0.35, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  const fg = dark ? P.paper : P.slate;
  const sub = dark ? "rgba(250,246,238,0.82)" : P.mute;

  // Header: brand
  drawMark(ctx, W - M - 30, M + 30, 30, dark);
  ctx.fillStyle = fg;
  ctx.font = '400 38px "Secular One"';
  ctx.fillText("אל בורות המים", W - M - 78, M + 44);
  ctx.textAlign = "left";
  ctx.font = '700 30px "Assistant"';
  ctx.fillStyle = sub;
  ctx.fillText(heDate(data.date), M, M + 42);
  ctx.textAlign = "right";

  // Route
  const routeBox = o.format === "story" ? { x: M + 40, y: 300, w: W - 2 * M - 80, h: 820 } : { x: M + 330, y: 190, w: W - 2 * M - 330, h: 420 };
  if (o.showRoute && data.route.length) {
    const lines = o.hideEndpoints && data.routeIsTrack ? data.route.map((l) => trimEnds(l, 0.1)) : data.route;
    drawRoute(ctx, lines, routeBox, dark ? "rgba(31,42,46,0.35)" : P.paper, o.format === "story" ? 24 : 18);
    drawRoute(ctx, lines, routeBox, dark ? P.ivory : P.sienna, o.format === "story" ? 11 : 9);
  }

  // Title block
  const titleY = o.format === "story" ? 1290 : 700;
  const tpx = fitText(ctx, data.trailName, (px) => `400 ${px}px "Secular One"`, W - 2 * M, o.format === "story" ? 104 : 84, 52);
  ctx.fillStyle = fg;
  ctx.fillText(data.trailName, W - M, titleY);
  let y = titleY + 18;
  if (data.segmentsLine) {
    ctx.fillStyle = dark ? P.ivory : P.sienna;
    const spx = fitText(ctx, data.segmentsLine, (px) => `700 ${px}px "Assistant"`, W - 2 * M, 40, 26);
    y += spx + 14;
    ctx.fillText(data.segmentsLine, W - M, y);
  }
  void tpx;

  // Stats
  const stats: { label: string; value: string; unit: string; pack?: boolean }[] = [];
  if (o.showDistance && data.distanceKm != null) stats.push({ label: "מרחק", value: data.distanceKm >= 100 ? String(Math.round(data.distanceKm)) : data.distanceKm.toFixed(1), unit: "ק״מ" });
  if (o.showDuration && data.durationMin != null) stats.push({ label: "משך", value: fmtDuration(data.durationMin), unit: data.durationMin >= 60 ? "שעות" : "דק׳" });
  if (o.showElevation && data.elevationM != null) stats.push({ label: "עלייה", value: data.elevationM.toLocaleString("he-IL"), unit: "מ׳" });
  if (o.showPoints && data.points != null) stats.push({ label: "מוצ׳ילות", value: String(data.points), unit: "", pack: true });

  const statsY = o.format === "story" ? 1640 : 930;
  if (stats.length) {
    ctx.fillStyle = dark ? "rgba(250,246,238,0.28)" : "#E3D8C4";
    ctx.fillRect(M, statsY - 130, W - 2 * M, 2);
    const colW = (W - 2 * M) / stats.length;
    let pack: HTMLImageElement | null = null;
    if (stats.some((s) => s.pack)) pack = await loadImage("data:image/svg+xml;charset=utf-8," + encodeURIComponent(backpackSvg)).catch(() => null);
    stats.forEach((s, i) => {
      const xr = W - M - i * colW;
      ctx.fillStyle = sub;
      ctx.font = '700 28px "Assistant"';
      ctx.fillText(s.label, xr, statsY - 70);
      ctx.fillStyle = fg;
      ctx.font = `400 ${o.format === "story" ? 84 : 72}px "Secular One"`;
      ctx.fillText(s.value, xr, statsY + 14);
      const vw = ctx.measureText(s.value).width;
      if (s.unit) {
        ctx.fillStyle = sub;
        ctx.font = '700 28px "Assistant"';
        ctx.fillText(s.unit, xr - vw - 12, statsY + 14);
      }
      if (s.pack && pack) ctx.drawImage(pack, xr - vw - 64, statsY - 46, 50, 58);
    });
  }
  if (o.photo && o.photoCredit) drawCredit(ctx, o.photoCredit, W, H);

  return c;
}

function drawCredit(ctx: CanvasRenderingContext2D, credit: string, W: number, H: number) {
  ctx.save();
  ctx.textAlign = "left";
  ctx.direction = "ltr";
  ctx.font = '400 20px "Assistant"';
  ctx.fillStyle = "rgba(250,248,244,0.7)";
  ctx.fillText(`Photo: ${credit}`.slice(0, 90), 40, H - 30);
  ctx.restore();
  void W;
}

/** Achievement card: deep-water background, a big backpack, the gain and the date. */
async function drawPassport(c: HTMLCanvasElement, ctx: CanvasRenderingContext2D, data: CardData, o: CardOptions, backpackSvg: string) {
  const W = c.width,
    H = c.height,
    M = 84,
    story = o.format === "story";
  ctx.fillStyle = P.slate;
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.strokeStyle = "rgba(155,213,212,0.16)";
  ctx.lineWidth = 3;
  for (let i = 1; i < 12; i++) {
    ctx.beginPath();
    ctx.arc(W / 2, story ? 640 : 380, i * 62, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
  drawMark(ctx, W - M - 30, M + 30, 30, true);
  ctx.fillStyle = P.paper;
  ctx.font = '400 38px "Secular One"';
  ctx.fillText("אל בורות המים", W - M - 78, M + 44);
  ctx.textAlign = "left";
  ctx.font = '700 30px "Assistant"';
  ctx.fillStyle = "rgba(250,248,244,0.75)";
  ctx.fillText(heDate(data.date), M, M + 42);

  const pack = await loadImage("data:image/svg+xml;charset=utf-8," + encodeURIComponent(backpackSvg)).catch(() => null);
  const ps = story ? 440 : 300;
  if (pack) ctx.drawImage(pack, (W - ps) / 2, (story ? 640 : 380) - ps * 0.58, ps, ps * 1.16);

  ctx.textAlign = "center";
  ctx.direction = "rtl";
  const gainY = story ? 1120 : 720;
  if (o.showPoints && data.points) {
    ctx.fillStyle = P.paper;
    ctx.font = `400 ${story ? 150 : 110}px "Secular One"`;
    ctx.fillText(`+${data.points.toLocaleString("he-IL")}`, W / 2, gainY);
    ctx.font = `700 ${story ? 44 : 36}px "Assistant"`;
    ctx.fillStyle = P.spring;
    ctx.fillText("מוצ׳ילות", W / 2, gainY + (story ? 70 : 54));
  }
  ctx.fillStyle = P.paper;
  fitText(ctx, data.trailName, (px) => `400 ${px}px "Secular One"`, W - 2 * M, story ? 84 : 64, 44);
  ctx.fillText(data.trailName, W / 2, story ? 1380 : 900);
  if (data.segmentsLine) {
    ctx.fillStyle = "rgba(250,248,244,0.75)";
    fitText(ctx, data.segmentsLine, (px) => `700 ${px}px "Assistant"`, W - 2 * M, 38, 24);
    ctx.fillText(data.segmentsLine, W / 2, story ? 1446 : 958);
  }
  if (story && data.totalPoints != null) {
    ctx.fillStyle = "rgba(155,213,212,0.18)";
    roundRect(ctx, M, 1600, W - 2 * M, 170, 40);
    ctx.fill();
    ctx.fillStyle = P.paper;
    ctx.font = '400 64px "Secular One"';
    const parts = [`${data.totalPoints.toLocaleString("he-IL")} מוצ׳ילות בדרכון`];
    if (data.trailsDone) parts.push(`${data.trailsDone} מסלולים`);
    fitText(ctx, parts.join(" · "), (px) => `400 ${px}px "Secular One"`, W - 2 * M - 60, 56, 34);
    ctx.fillText(parts.join(" · "), W / 2, 1705);
  }
  ctx.textAlign = "right";
  return c;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function canvasToBlob(c: HTMLCanvasElement): Promise<Blob> {
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("export failed"))), "image/png"));
}

// ---------- public link (no server: the summary travels in the URL fragment) ----------
export interface PublicSummary {
  n: string;
  s?: string;
  d: string;
  km?: number;
  min?: number;
  el?: number;
  p?: number;
  r?: [number, number][][];
}

export function encodeSummary(s: PublicSummary): string {
  const bytes = new TextEncoder().encode(JSON.stringify(s));
  let bin = "";
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function decodeSummary(h: string): PublicSummary | null {
  try {
    const b64 = h.replace(/-/g, "+").replace(/_/g, "/");
    const bin = atob(b64 + "===".slice((b64.length + 3) % 4));
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    const o = JSON.parse(new TextDecoder().decode(bytes));
    if (typeof o?.n !== "string" || typeof o?.d !== "string") return null;
    return o;
  } catch {
    return null;
  }
}

/** Reduce a route to at most `max` points total and 4 decimals (~10 m). */
export function compactRoute(lines: [number, number][][], max = 400): [number, number][][] {
  const total = lines.reduce((a, l) => a + l.length, 0);
  const step = Math.max(1, Math.ceil(total / max));
  return lines
    .map((l) => l.filter((_, i) => i % step === 0 || i === l.length - 1).map(([x, y]) => [+x.toFixed(4), +y.toFixed(4)] as [number, number]))
    .filter((l) => l.length > 1);
}
