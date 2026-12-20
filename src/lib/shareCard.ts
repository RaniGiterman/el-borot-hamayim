"use client";
import { trimEnds } from "./geo";

export type CardFormat = "story" | "square";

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
}

export interface CardOptions {
  format: CardFormat;
  showDistance: boolean;
  showDuration: boolean;
  showElevation: boolean;
  showPoints: boolean;
  showRoute: boolean;
  hideEndpoints: boolean;
  photo: Blob | null;
}

const P = { paper: "#FAF6EE", ivory: "#EBD3A2", sienna: "#BB7125", olive: "#6B7140", slate: "#34454C", ink: "#1F2A2E", mute: "#5B676B" };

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

  return c;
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
