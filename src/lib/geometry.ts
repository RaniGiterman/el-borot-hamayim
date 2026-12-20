"use client";
import { useSyncExternalStore } from "react";
import { bboxOf, chainLines, lineKm, simplifyLine } from "./geo";
import type { BBox, Line } from "./types";

/** On-demand route geometry for marked local routes, cached on the device. */
export interface Geo {
  lines: Line[];
  km: number;
  bbox: BBox;
}

const KEY = "ebh:geo:v1";
const KM_KEY = "ebh:geo-km:v1"; // tiny, never evicted: keeps rewards stable
let kmMap: Record<string, number> = {};
const MAX = 150;
let cache = new Map<number, Geo>();
let loaded = false;
let version = 0;
const listeners = new Set<() => void>();
const inflight = new Map<number, Promise<Geo | null>>();

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) cache = new Map(JSON.parse(raw));
    kmMap = JSON.parse(localStorage.getItem(KM_KEY) || "{}");
  } catch {
    /* ignore */
  }
}
function persist() {
  try {
    const entries = [...cache.entries()].slice(-MAX);
    localStorage.setItem(KEY, JSON.stringify(entries));
  } catch {
    /* quota: keep in memory only */
  }
}
function emit() {
  version++;
  listeners.forEach((l) => l());
}

export function getKnownKm(id: number): number | undefined {
  load();
  return kmMap[id];
}

export function getGeo(id: number): Geo | undefined {
  load();
  return cache.get(id);
}

export function useGeoVersion(): number {
  return useSyncExternalStore(
    (l) => {
      load();
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => version,
    () => 0,
  );
}

type Member = { type: string; ref: number; geometry?: { lat: number; lon: number }[] };

function toGeo(members: Member[]): Geo | null {
  const ways = members.filter((m) => m.type === "way" && m.geometry?.length).map((m) => m.geometry!.map((g) => [g.lon, g.lat] as [number, number]));
  const chained = chainLines(ways);
  if (!chained.length) return null;
  const km = chained.reduce((a, l) => a + lineKm(l), 0);
  const lines = chained.map((l) => simplifyLine(l)).filter((l) => l.length > 1);
  const bbox = bboxOf(lines) as BBox;
  return { lines, km: +km.toFixed(2), bbox };
}

/** Geometry prepared at build time (fast, same origin, works offline once cached). */
async function viaBuild(id: number): Promise<Geo | null> {
  const r = await fetch(`/data/geo/${id}.json`);
  if (!r.ok) return null;
  const j = (await r.json()) as Geo;
  return j.lines?.length ? j : null;
}

async function viaOverpass(id: number): Promise<Geo | null> {
  for (const url of ["https://overpass-api.de/api/interpreter", "https://overpass.private.coffee/api/interpreter"]) {
    try {
      const r = await fetch(url, { method: "POST", body: "data=" + encodeURIComponent(`[out:json][timeout:25];rel(${id});out geom;`), headers: { "Content-Type": "application/x-www-form-urlencoded" } });
      if (!r.ok) continue;
      const j = await r.json();
      const rel = j.elements?.find((e: { type: string; id: number }) => e.type === "relation" && e.id === id);
      const g = rel ? toGeo(rel.members) : null;
      if (g) return g;
    } catch {
      /* next */
    }
  }
  return null;
}

async function viaOsmApi(id: number): Promise<Geo | null> {
  const r = await fetch(`https://api.openstreetmap.org/api/0.6/relation/${id}/full.json`);
  if (!r.ok) return null;
  const j = await r.json();
  const nodes = new Map<number, { lat: number; lon: number }>();
  const ways = new Map<number, number[]>();
  let rel: { members: Member[] } | null = null;
  for (const e of j.elements) {
    if (e.type === "node") nodes.set(e.id, { lat: e.lat, lon: e.lon });
    else if (e.type === "way") ways.set(e.id, e.nodes);
    else if (e.type === "relation" && e.id === id) rel = e;
  }
  if (!rel) return null;
  return toGeo(rel.members.map((m) => (m.type === "way" && ways.has(m.ref) ? { ...m, geometry: ways.get(m.ref)!.map((n) => nodes.get(n)!).filter(Boolean) } : m)));
}

export function loadGeometry(id: number): Promise<Geo | null> {
  load();
  const hit = cache.get(id);
  if (hit) return Promise.resolve(hit);
  if (!inflight.has(id)) {
    inflight.set(
      id,
      (async () => {
        const g = (await viaBuild(id).catch(() => null)) ?? (await viaOsmApi(id).catch(() => null)) ?? (await viaOverpass(id));
        if (g) {
          cache.delete(id);
          cache.set(id, g);
          kmMap[id] = g.km;
          try {
            localStorage.setItem(KM_KEY, JSON.stringify(kmMap));
          } catch {
            /* ignore */
          }
          persist();
          emit();
        }
        return g;
      })().finally(() => inflight.delete(id)),
    );
  }
  return inflight.get(id)!;
}
