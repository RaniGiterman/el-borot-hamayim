"use client";
import * as maplibregl from "maplibre-gl";
import type { GeoJSONSource, LngLatBoundsLike, Map as MLMap } from "maplibre-gl";
import { useEffect, useMemo, useRef, useState } from "react";
import type { BBox, Trail } from "@/lib/types";

export const ISRAEL_BOUNDS: LngLatBoundsLike = [
  [34.2, 29.45],
  [35.95, 33.4],
];

if (typeof window !== "undefined") maplibregl.setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");

const STYLE_URL = process.env.NEXT_PUBLIC_MAP_STYLE_URL || "https://tiles.openfreemap.org/styles/positron";

const C = {
  idle: "#7C8A8F",
  done: "#6B7140",
  sel: "#BB7125",
  casing: "#FAF6EE",
  track: "#34454C",
};

export interface MapSelection {
  trailId: string | null;
  segmentId: string | null;
}

interface Props {
  trails: Trail[];
  completed: Set<string>;
  selection?: MapSelection;
  onSelect?: (s: MapSelection) => void;
  onViewChange?: (bbox: BBox) => void;
  focus?: BBox | null;
  track?: [number, number][] | null;
  interactive?: boolean;
  showControls?: boolean;
  className?: string;
  onlyCompleted?: boolean;
}

function featuresFor(trails: Trail[], completed: Set<string>, onlyCompleted: boolean) {
  const features: GeoJSON.Feature[] = [];
  for (const t of trails) {
    const segsWithGeo = t.segments.filter((s) => s.lines.length);
    if (segsWithGeo.length) {
      for (const s of segsWithGeo) {
        const done = completed.has(s.id);
        if (onlyCompleted && !done) continue;
        features.push({
          type: "Feature",
          properties: { trailId: t.id, segId: s.id, done },
          geometry: { type: "MultiLineString", coordinates: s.lines },
        });
      }
    } else if (t.lines.length) {
      // Geometry exists only at trail level: render once; completion shown when every segment is done.
      const done = t.segments.length > 0 && t.segments.every((s) => completed.has(s.id));
      if (onlyCompleted && !done) continue;
      features.push({
        type: "Feature",
        properties: { trailId: t.id, segId: "", done },
        geometry: { type: "MultiLineString", coordinates: t.lines },
      });
    }
  }
  return { type: "FeatureCollection" as const, features };
}

/** Warm, restrained recolouring of the vector basemap. */
function warmStyle(map: MLMap) {
  const style = map.getStyle();
  for (const l of style.layers ?? []) {
    const id = l.id.toLowerCase();
    try {
      if (l.type === "background") map.setPaintProperty(l.id, "background-color", "#F3EDE1");
      else if (l.type === "fill" && id.includes("water")) map.setPaintProperty(l.id, "fill-color", "#C8D3D2");
      else if (l.type === "line" && id.includes("water")) map.setPaintProperty(l.id, "line-color", "#B9C7C6");
      else if (l.type === "fill" && /(park|wood|forest|grass|landcover|nature)/.test(id)) map.setPaintProperty(l.id, "fill-color", "#E4E2CB");
      else if (l.type === "fill" && /(landuse|residential)/.test(id)) map.setPaintProperty(l.id, "fill-color", "#EEE6D6");
      else if (l.type === "fill" && id.includes("building")) map.setPaintProperty(l.id, "fill-color", "#E6DCCB");
      else if (l.type === "line" && /(road|highway|street|bridge|tunnel)/.test(id)) map.setPaintProperty(l.id, "line-color", "#FFFFFF");
      else if (l.type === "symbol") {
        map.setPaintProperty(l.id, "text-color", "#5B676B");
        map.setPaintProperty(l.id, "text-halo-color", "#F3EDE1");
      }
    } catch {
      /* some layers use expressions we leave untouched */
    }
  }
}

export default function TrailMap({
  trails,
  completed,
  selection,
  onSelect,
  onViewChange,
  focus,
  track,
  interactive = true,
  showControls = true,
  className = "",
  onlyCompleted = false,
}: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MLMap | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [terrain, setTerrain] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locMsg, setLocMsg] = useState<string | null>(null);
  const meMarker = useRef<maplibregl.Marker | null>(null);
  const cb = useRef({ onSelect, onViewChange });
  cb.current = { onSelect, onViewChange };

  const data = useMemo(() => featuresFor(trails, completed, onlyCompleted), [trails, completed, onlyCompleted]);

  // init
  useEffect(() => {
    if (!ref.current) return;
    let map: MLMap;
    try {
      map = new maplibregl.Map({
        container: ref.current,
        style: STYLE_URL,
        bounds: focus ?? ISRAEL_BOUNDS,
        fitBoundsOptions: { padding: 32 },
        maxBounds: [
          [32.5, 28.5],
          [37.5, 34.5],
        ],
        interactive,
        attributionControl: { compact: true },
        dragRotate: false,
        pitchWithRotate: false,
        cooperativeGestures: false,
      });
    } catch {
      setFailed("הדפדפן לא תומך בהצגת מפה (WebGL).");
      return;
    }
    mapRef.current = map;
    map.touchZoomRotate.disableRotation();

    map.on("error", (e) => {
      const msg = String((e as unknown as { error?: { message?: string } }).error?.message || "");
      if (/style|Failed to fetch|NetworkError/i.test(msg) && !map.isStyleLoaded()) setFailed("לא ניתן לטעון את רקע המפה. בדקו את החיבור לרשת.");
    });

    map.on("load", () => {
      warmStyle(map);
      const firstSymbol = map.getStyle().layers?.find((l) => l.type === "symbol")?.id;

      map.addSource("topo", {
        type: "raster",
        tiles: ["https://a.tile.opentopomap.org/{z}/{x}/{y}.png", "https://b.tile.opentopomap.org/{z}/{x}/{y}.png", "https://c.tile.opentopomap.org/{z}/{x}/{y}.png"],
        tileSize: 256,
        maxzoom: 17,
        attribution: '© <a href="https://opentopomap.org">OpenTopoMap</a> (CC-BY-SA)',
      });
      map.addLayer({ id: "topo", type: "raster", source: "topo", layout: { visibility: "none" }, paint: { "raster-opacity": 0.55, "raster-saturation": -0.55 } }, firstSymbol);

      map.addSource("trails", { type: "geojson", data, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' });
      map.addLayer({
        id: "trails-casing",
        type: "line",
        source: "trails",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": C.casing, "line-width": ["interpolate", ["linear"], ["zoom"], 7, 3, 13, 7] },
      });
      map.addLayer({
        id: "trails-line",
        type: "line",
        source: "trails",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": ["case", ["get", "done"], C.done, C.idle],
          "line-opacity": ["case", ["get", "done"], 1, 0.72],
          "line-width": ["interpolate", ["linear"], ["zoom"], 7, ["case", ["get", "done"], 2.4, 1.6], 13, ["case", ["get", "done"], 5, 3.4]],
        },
      });
      map.addLayer({
        id: "trails-selected",
        type: "line",
        source: "trails",
        filter: ["==", ["get", "segId"], "__none__"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": C.sel, "line-width": ["interpolate", ["linear"], ["zoom"], 7, 3.4, 13, 6.5] },
      });
      map.addLayer({
        id: "trails-hit",
        type: "line",
        source: "trails",
        paint: { "line-color": "#000", "line-opacity": 0, "line-width": 18 },
      });

      map.addSource("track", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      map.addLayer({
        id: "track",
        type: "line",
        source: "track",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": C.track, "line-width": 3.5, "line-dasharray": [1, 1.6] },
      });

      if (interactive) {
        map.on("click", "trails-hit", (e) => {
          const f = e.features?.[0];
          if (!f) return;
          const p = f.properties as { trailId: string; segId: string };
          cb.current.onSelect?.({ trailId: p.trailId, segmentId: p.segId || null });
        });
        map.on("click", (e) => {
          const hits = map.queryRenderedFeatures(e.point, { layers: ["trails-hit"] });
          if (!hits.length) cb.current.onSelect?.({ trailId: null, segmentId: null });
        });
        map.on("mouseenter", "trails-hit", () => (map.getCanvas().style.cursor = "pointer"));
        map.on("mouseleave", "trails-hit", () => (map.getCanvas().style.cursor = ""));
      }
      const emit = () => {
        const b = map.getBounds();
        cb.current.onViewChange?.([b.getWest(), b.getSouth(), b.getEast(), b.getNorth()]);
      };
      map.on("moveend", emit);
      emit();
      setReady(true);
    });

    return () => {
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const m = mapRef.current;
    if (!ready || !m) return;
    (m.getSource("trails") as GeoJSONSource | undefined)?.setData(data);
  }, [data, ready]);

  useEffect(() => {
    const m = mapRef.current;
    if (!ready || !m) return;
    const s = selection;
    const filter: maplibregl.FilterSpecification = !s?.trailId
      ? ["==", ["get", "segId"], "__none__"]
      : s.segmentId
        ? ["==", ["get", "segId"], s.segmentId]
        : ["==", ["get", "trailId"], s.trailId];
    m.setFilter("trails-selected", filter);
  }, [selection, ready]);

  useEffect(() => {
    const m = mapRef.current;
    if (!ready || !m || !focus) return;
    m.fitBounds(
      [
        [focus[0], focus[1]],
        [focus[2], focus[3]],
      ],
      { padding: { top: 60, bottom: 60, left: 40, right: 40 }, maxZoom: 14, duration: 700 },
    );
  }, [focus, ready]);

  useEffect(() => {
    const m = mapRef.current;
    if (!ready || !m) return;
    (m.getSource("track") as GeoJSONSource | undefined)?.setData({
      type: "FeatureCollection",
      features: track && track.length > 1 ? [{ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: track } }] : [],
    });
  }, [track, ready]);

  useEffect(() => {
    const m = mapRef.current;
    if (!ready || !m) return;
    m.setLayoutProperty("topo", "visibility", terrain ? "visible" : "none");
  }, [terrain, ready]);

  function locate() {
    if (!("geolocation" in navigator)) {
      setLocMsg("הדפדפן לא תומך באיתור מיקום.");
      return;
    }
    setLocating(true);
    setLocMsg(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const m = mapRef.current;
        if (!m) return;
        const ll: [number, number] = [pos.coords.longitude, pos.coords.latitude];
        if (!meMarker.current) {
          const el = document.createElement("div");
          el.style.cssText =
            "width:16px;height:16px;border-radius:50%;background:#34454C;box-shadow:0 0 0 4px rgba(250,246,238,.95),0 0 0 10px rgba(52,69,76,.15)";
          el.setAttribute("aria-label", "המיקום שלי");
          meMarker.current = new maplibregl.Marker({ element: el });
        }
        meMarker.current.setLngLat(ll).addTo(m);
        m.flyTo({ center: ll, zoom: Math.max(m.getZoom(), 12), duration: 900 });
      },
      (err) => {
        setLocating(false);
        setLocMsg(err.code === err.PERMISSION_DENIED ? "הגישה למיקום נחסמה. אפשר לאשר אותה בהגדרות הדפדפן." : "לא הצלחנו לאתר את המיקום כרגע.");
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 },
    );
  }

  return (
    <div className={className || "relative"}>
      <div ref={ref} style={{ position: "absolute", inset: 0 }} role="application" aria-label="מפת שבילים" />
      {failed && (
        <div className="absolute inset-0 grid place-items-center bg-sand p-6 text-center">
          <p className="text-mute max-w-xs">{failed}</p>
        </div>
      )}
      {showControls && ready && (
        <div className="absolute top-3 left-3 flex flex-col items-start gap-2">
          <div className="flex rounded-full bg-paper/95 shadow-sm overflow-hidden text-[13px] font-bold">
            <button aria-pressed={!terrain} onClick={() => setTerrain(false)} className={`px-3.5 py-2 ${!terrain ? "bg-slate text-paper" : "text-slate"}`}>
              מפה
            </button>
            <button aria-pressed={terrain} onClick={() => setTerrain(true)} className={`px-3.5 py-2 ${terrain ? "bg-slate text-paper" : "text-slate"}`}>
              תבליט
            </button>
          </div>
          <button onClick={locate} disabled={locating} className="rounded-full bg-paper/95 shadow-sm px-3.5 py-2 text-[13px] font-bold text-slate">
            {locating ? "מאתר…" : "המיקום שלי"}
          </button>
          {locMsg && <p className="max-w-[220px] rounded-xl bg-paper/95 px-3 py-2 text-xs text-danger shadow-sm" role="status">{locMsg}</p>}
        </div>
      )}
    </div>
  );
}
