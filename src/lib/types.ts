export type Difficulty = "easy" | "moderate" | "difficult" | "very-difficult";
export type Region =
  | "golan"
  | "galilee"
  | "valleys"
  | "coast"
  | "jerusalem"
  | "shfela"
  | "negev"
  | "arava"
  | "national";

export type Line = [number, number][];
export type BBox = [number, number, number, number];

/** Computed from a terrain model at import time (never official). */
export interface Elevation {
  gainM: number;
  lossM: number;
  minM: number;
  maxM: number;
  /** [km from start, metres]; null on a whole-trail segment (the trail carries it). */
  profile: [number, number][] | null;
}

export interface Source {
  label: string;
  url: string;
}

export interface Segment {
  id: string;
  n: number;
  nameHe: string;
  difficulty: Difficulty | null;
  difficultyNote: string | null;
  officialKm: number | null;
  computedKm: number | null;
  lines: Line[];
  bbox: BBox | null;
  /** split-at-boundaries: cut from the trail line at catalogued points — approximate. */
  geometrySource: "osm-relation" | "osm-child-relation" | "split-at-boundaries" | "demo" | null;
  elevation?: Elevation | null;
}

export interface Official {
  distanceKm: number | null;
  distanceNote?: string | null;
  marking?: string | null;
  seasons?: string[] | null;
  difficulty?: Difficulty | null;
  elevationGainM?: number | null;
  elevationLossM?: number | null;
  elevationNote?: string | null;
  circular?: boolean | null;
  start?: string | null;
  end?: string | null;
  durationNote?: string | null;
}

export interface Trail {
  id: string;
  nameHe: string;
  nameEn: string | null;
  kind: "long-distance" | "regional" | "local";
  curated: boolean;
  region: Region | null;
  official: Official;
  sources: Source[];
  safety: string | null;
  osm: { id: number; name: string | null; network: string | null } | null;
  computedKm: number | null;
  bbox: BBox | null;
  lines: Line[];
  segmentsNote: string | null;
  segments: Segment[];
  verifiedAt: string;
  /** First point of the imported line (or null). */
  start?: [number, number] | null;
  /** Representative point for routes whose line loads on demand. */
  center?: [number, number] | null;
  photo?: Photo | null;
  /** Line geometry is fetched on demand. */
  lazy?: boolean;
  /** Trail marking colour from OSM (red, blue, green, black…). */
  colour?: string | null;
  elevation?: Elevation | null;
}

export interface Photo {
  url: string;
  credit: string;
}

/** Compact record for a marked local route; its line is fetched on demand. */
export interface LocalRoute {
  id: number;
  n: string;
  en: string | null;
  c: [number, number];
  km: number | null;
  col: string | null;
  rt: 0 | 1;
  img: string | null;
}

export interface IngestReport {
  generatedAt: string;
  source: string;
  license: string;
  ok: boolean;
  endpoint: string | null;
  osmRelations: number;
  catalogMatched: { id: string; osm: { id: number; name: string | null } | null }[];
  catalogUnmatched: { id: string }[];
  notImported: { nameHe: string; reason: string }[];
  routes: number;
  segments: number;
  segmentsWithGeometry: number;
  error: string | null;
}

export interface TrailData {
  demo: boolean;
  report: IngestReport;
  trails: Trail[];
  local?: LocalRoute[];
}

/** [lon, lat, unix ms, accuracy m] */
export type TrackPoint = [number, number, number, number?];

export interface Activity {
  id: string;
  createdAt: number;
  updatedAt: number;
  date: string; // YYYY-MM-DD
  title: string | null;
  segmentIds: string[];
  durationMin: number | null;
  distanceKm: number | null;
  notes: string;
  rating: number | null; // 1..5
  companions: string;
  photoIds: string[];
  source: "manual" | "quick" | "gps" | "gpx";
  track: TrackPoint[] | null;
}

export interface AppState {
  version: 1;
  onboarded: boolean;
  profileName: string;
  activities: Activity[];
}
