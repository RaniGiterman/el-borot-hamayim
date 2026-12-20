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
  geometrySource: "osm-relation" | "osm-child-relation" | "demo" | null;
  /** "estimate" when the length is a share of the trail total, not measured or published. */
  kmQuality?: "official" | "geometry" | "estimate";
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
  /** Trail marking colour from OSM (red, blue, green, black…). Legacy. */
  colour?: string | null;
  /** Parsed trail blaze: stripe colours + Hebrew label. */
  marking?: Marking | null;
  /** More than a day's walk. */
  multiDay?: boolean;
  /** Alternative names (search). */
  alt?: string[];
  /** Cumulative elevation gain estimate (SRTM), metres. */
  gainEstimate?: number | null;
  /** How `start` was chosen: mapped access point, linear start, or just a point on a loop. */
  startKind?: "access" | "start" | "onroute" | null;
  /** Light outline for thumbnails and low-zoom display. */
  shape?: Line[] | null;
  /** Ids of duplicate records merged into this one. */
  aliases?: string[];
}

export interface Marking {
  s: string[];
  he: string;
}

export interface Photo {
  url: string;
  small?: string;
  credit: string;
  ratio?: number;
}

/** Compact record for a marked local route; its line is fetched on demand. */
export interface LocalRoute {
  id: number;
  n: string;
  c: [number, number];
  km: number | null;
  rt: 0 | 1;
  /** v2 fields (build-time processed) */
  alt?: string[];
  sk?: "access" | "start" | "onroute";
  gaps?: number;
  mk?: Marking | null;
  photo?: Photo | null;
  shape?: Line[];
  bbox?: BBox;
  gain?: number | null;
  reg?: Region;
  dup?: number[];
  /** v1 legacy fields */
  en?: string | null;
  col?: string | null;
  img?: string | null;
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
  version?: string;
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
