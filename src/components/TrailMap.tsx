"use client";
import * as maplibregl from "maplibre-gl";
import type { GeoJSONSource, LngLatBoundsLike, Map as MLMap } from "maplibre-gl";
import { useEffect, useMemo, useRef, useState } from "react";
import type { BBox, Trail } from "@/lib/types";

if (typeof window !== "undefined") {
  maplibregl.setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");
  // Correct right-to-left shaping for Hebrew labels.
  if (maplibregl.getRTLTextPluginStatus() === "unavailable") maplibregl.setRTLTextPlugin("/maplibre/rtl-text.js", true).catch(() => {});
}

export const ISRAEL_BOUNDS: LngLatBoundsLike = [
  [34.25, 29.45],
  [35.9, 33.35],
];

const STYLE_URL = process.env.NEXT_PUBLIC_MAP_STYLE_URL || "https://tiles.openfreemap.org/styles/liberty";

const C = {
  idle: "#DA525D",
  done: "#6B7140",
  sel: "#BB7125",
  casing: "#FFFFFF",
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
  showPoints?: boolean;
  className?: string;
  onlyCompleted?: boolean;
  fitPadding?: { top: number; bottom: number; left: number; right: number };
}

function lineFeatures(trails: Trail[], completed: Set<string>, onlyCompleted: boolean) {
  const features: GeoJSON.Feature[] = [];
  for (const t of trails) {
    const segsWithGeo = t.segments.filter((s) => s.lines.length);
    if (segsWithGeo.length && segsWithGeo.length === t.segments.length) {
      for (const s of segsWithGeo) {
        const done = completed.has(s.id);
        if (onlyCompleted && !done) continue;
        features.push({ type: "Feature", properties: { trailId: t.id, segId: s.id, done }, geometry: { type: "MultiLineString", coordinates: s.lines } });
      }
    } else if (t.lines.length) {
      const done = t.segments.length > 0 && t.segments.every((s) => completed.has(s.id));
      if (onlyCompleted && !done) continue;
      features.push({ type: "Feature", properties: { trailId: t.id, segId: "", done }, geometry: { type: "MultiLineString", coordinates: t.lines } });
    }
  }
  return { type: "FeatureCollection" as const, features };
}

function pointFeatures(trails: Trail[], completed: Set<string>) {
  const features: GeoJSON.Feature[] = [];
  for (const t of trails) {
    const p = t.start ?? t.center;
    if (!p) continue;
    const done = t.segments.some((s) => completed.has(s.id));
    features.push({ type: "Feature", properties: { trailId: t.id, done, major: t.kind === "local" ? 0 : 1 }, geometry: { type: "Point", coordinates: p } });
  }
  return { type: "FeatureCollection" as const, features };
}

/** Warm summer palette; keeps only the big place names so the trails stay readable. */
function summerStyle(map: MLMap) {
  for (const l of map.getStyle().layers ?? []) {
    const id = l.id.toLowerCase();
    try {
      if (l.type === "symbol") {
        const keep = /^(label_city|label_country|water_name|label_state)/.test(id);
        if (!keep) map.setLayoutProperty(l.id, "visibility", "none");
        else {
          map.setPaintProperty(l.id, "text-color", "#3F4F55");
          map.setPaintProperty(l.id, "text-halo-color", "rgba(255,250,240,.9)");
          map.setPaintProperty(l.id, "text-halo-width", 1.4);
        }
        continue;
      }
      if (l.type === "fill-extrusion") {
        map.setLayoutProperty(l.id, "visibility", "none");
        continue;
      }
      if (l.type === "background") map.setPaintProperty(l.id, "background-color", "#F6ECD6");
      else if (l.type === "fill" && id.includes("water")) map.setPaintProperty(l.id, "fill-color", "#7FCDE3");
      else if (l.type === "line" && /water|river|stream/.test(id)) map.setPaintProperty(l.id, "line-color", "#8FD3E6");
      else if (l.type === "fill" && /(wood|forest)/.test(id)) map.setPaintProperty(l.id, "fill-color", "#C3DB9A");
      else if (l.type === "fill" && /(park|grass|meadow|scrub|landcover)/.test(id)) map.setPaintProperty(l.id, "fill-color", "#DCE9B4");
      else if (l.type === "fill" && /(sand|beach|bare)/.test(id)) map.setPaintProperty(l.id, "fill-color", "#F3DDB0");
      else if (l.type === "fill" && /(residential|landuse|built)/.test(id)) map.setPaintProperty(l.id, "fill-color", "#F0E3CB");
      else if (l.type === "fill" && id.includes("building")) map.setPaintProperty(l.id, "fill-color", "#EADBC2");
      else if (l.type === "line" && /(boundary|admin)/.test(id)) map.setLayoutProperty(l.id, "visibility", "none");
    } catch {
      /* layers with expression-only paint keep their defaults */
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
  showPoints = true,
  className = "",
  onlyCompleted = false,
  fitPadding = { top: 40, bottom: 40, left: 40, right: 40 },
}: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MLMap | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [locMsg, setLocMsg] = useState<string | null>(null);
  const meMarker = useRef<maplibregl.Marker | null>(null);
  const padRef = useRef(fitPadding);
  padRef.current = fitPadding;
  const cb = useRef({ onSelect, onViewChange });
  cb.current = { onSelect, onViewChange };

  const lines = useMemo(() => lineFeatures(trails, completed, onlyCompleted), [trails, completed, onlyCompleted]);
  const points = useMemo(() => (showPoints ? pointFeatures(trails, completed) : { type: "FeatureCollection" as const, features: [] }), [trails, completed, showPoints]);

  useEffect(() => {
    if (!ref.current) return;
    let map: MLMap;
    try {
      map = new maplibregl.Map({
        container: ref.current,
        style: STYLE_URL,
        bounds: focus ?? ISRAEL_BOUNDS,
        fitBoundsOptions: { padding: 40 },
        maxBounds: [
          [32.5, 28.5],
          [37.5, 34.5],
        ],
        interactive,
        attributionControl: { compact: true },
        dragRotate: false,
        pitchWithRotate: false,
      });
    } catch {
      setFailed("הדפדפן לא תומך בהצגת מפה.");
      return;
    }
    mapRef.current = map;
    map.touchZoomRotate.disableRotation();

    map.on("load", () => {
      summerStyle(map);

      map.addSource("trails", { type: "geojson", data: lines, attribution: "© OpenStreetMap" });
      map.addLayer({ id: "trails-casing", type: "line", source: "trails", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": C.casing, "line-width": ["interpolate", ["linear"], ["zoom"], 7, 3.5, 13, 8] } });
      map.addLayer({
        id: "trails-line",
        type: "line",
        source: "trails",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": ["case", ["get", "done"], C.done, C.idle], "line-width": ["interpolate", ["linear"], ["zoom"], 7, 2, 13, 4.5] },
      });
      map.addLayer({ id: "trails-glow", type: "line", source: "trails", filter: ["==", ["get", "segId"], "__none__"], layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": C.sel, "line-width": ["interpolate", ["linear"], ["zoom"], 7, 10, 13, 18], "line-opacity": 0.28, "line-blur": 4 } });
      map.addLayer({ id: "trails-selected", type: "line", source: "trails", filter: ["==", ["get", "segId"], "__none__"], layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": C.sel, "line-width": ["interpolate", ["linear"], ["zoom"], 7, 3.6, 13, 7] } });
      map.addLayer({ id: "trails-hit", type: "line", source: "trails", paint: { "line-color": "#000", "line-opacity": 0, "line-width": 20 } });

      map.addSource("points", { type: "geojson", data: points, cluster: true, clusterRadius: 44, clusterMaxZoom: 11 });
      map.addLayer({
        id: "clusters",
        type: "circle",
        source: "points",
        filter: ["has", "point_count"],
        paint: {
          "circle-color": "#DA525D",
          "circle-opacity": 0.92,
          "circle-radius": ["step", ["get", "point_count"], 15, 20, 19, 100, 24, 400, 30],
          "circle-stroke-color": "#FFFFFF",
          "circle-stroke-width": 3,
        },
      });
      map.addLayer({
        id: "cluster-count",
        type: "symbol",
        source: "points",
        filter: ["has", "point_count"],
        layout: { "text-field": ["get", "point_count_abbreviated"], "text-font": ["Noto Sans Bold"], "text-size": 13, "text-allow-overlap": true },
        paint: { "text-color": "#FFFFFF" },
      });
      map.addLayer({
        id: "point",
        type: "circle",
        source: "points",
        filter: ["!", ["has", "point_count"]],
        paint: {
          "circle-color": ["case", ["get", "done"], C.done, C.idle],
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 7, ["case", ["==", ["get", "major"], 1], 7, 5], 14, ["case", ["==", ["get", "major"], 1], 10, 8]],
          "circle-stroke-color": "#FFFFFF",
          "circle-stroke-width": 2.5,
        },
      });
      map.addLayer({
        id: "point-selected",
        type: "circle",
        source: "points",
        filter: ["==", ["get", "trailId"], "__none__"],
        paint: { "circle-color": C.sel, "circle-radius": 11, "circle-stroke-color": "#FFFFFF", "circle-stroke-width": 3.5 },
      });

      map.addSource("track", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      map.addLayer({ id: "track", type: "line", source: "track", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": C.track, "line-width": 3.5, "line-dasharray": [1, 1.6] } });

      if (interactive) {
        const pick = (trailId: string, segId: string | null) => cb.current.onSelect?.({ trailId, segmentId: segId || null });
        map.on("click", "trails-hit", (e) => {
          const p = e.features?.[0]?.properties as { trailId: string; segId: string } | undefined;
          if (p) pick(p.trailId, p.segId);
        });
        map.on("click", "point", (e) => {
          const p = e.features?.[0]?.properties as { trailId: string } | undefined;
          if (p) pick(p.trailId, null);
        });
        map.on("click", "clusters", async (e) => {
          const f = e.features?.[0];
          if (!f) return;
          const zoom = await (map.getSource("points") as GeoJSONSource).getClusterExpansionZoom(f.properties!.cluster_id);
          map.easeTo({ center: (f.geometry as GeoJSON.Point).coordinates as [number, number], zoom: zoom + 0.3, duration: 600 });
        });
        map.on("click", (e) => {
          const hits = map.queryRenderedFeatures(e.point, { layers: ["trails-hit", "point", "clusters"] });
          if (!hits.length) cb.current.onSelect?.({ trailId: null, segmentId: null });
        });
        for (const layer of ["trails-hit", "point", "clusters"]) {
          map.on("mouseenter", layer, () => (map.getCanvas().style.cursor = "pointer"));
          map.on("mouseleave", layer, () => (map.getCanvas().style.cursor = ""));
        }
      }
      const emit = () => {
        const b = map.getBounds();
        cb.current.onViewChange?.([b.getWest(), b.getSouth(), b.getEast(), b.getNorth()]);
      };
      map.on("moveend", emit);
      emit();
      setReady(true);
    });

    map.on("error", (e) => {
      const msg = String((e as unknown as { error?: { message?: string } }).error?.message || "");
      if (/style/i.test(msg) && !map.isStyleLoaded()) setFailed("לא ניתן לטעון את המפה. בדקו את החיבור לרשת.");
    });

    return () => {
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (ready) (mapRef.current?.getSource("trails") as GeoJSONSource | undefined)?.setData(lines);
  }, [lines, ready]);
  useEffect(() => {
    if (ready) (mapRef.current?.getSource("points") as GeoJSONSource | undefined)?.setData(points);
  }, [points, ready]);

  useEffect(() => {
    const m = mapRef.current;
    if (!ready || !m) return;
    const s = selection;
    const f: maplibregl.FilterSpecification = !s?.trailId ? ["==", ["get", "segId"], "__none__"] : s.segmentId ? ["==", ["get", "segId"], s.segmentId] : ["==", ["get", "trailId"], s.trailId];
    m.setFilter("trails-selected", f);
    m.setFilter("trails-glow", f);
    m.setFilter("point-selected", ["==", ["get", "trailId"], s?.trailId ?? "__none__"]);
  }, [selection, ready]);

  useEffect(() => {
    const m = mapRef.current;
    if (!ready || !m || !focus) return;
    const isPoint = focus[0] === focus[2] && focus[1] === focus[3];
    if (isPoint) m.flyTo({ center: [focus[0], focus[1]], zoom: Math.max(m.getZoom(), 12.5), duration: 800 });
    else
      m.fitBounds(
        [
          [focus[0], focus[1]],
          [focus[2], focus[3]],
        ],
        { padding: padRef.current, maxZoom: 14, duration: 800 },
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

  function locate() {
    if (!("geolocation" in navigator)) return setLocMsg("הדפדפן לא תומך באיתור מיקום.");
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
          el.style.cssText = "width:18px;height:18px;border-radius:50%;background:#34454C;box-shadow:0 0 0 4px #fff,0 0 0 12px rgba(52,69,76,.18)";
          meMarker.current = new maplibregl.Marker({ element: el });
        }
        meMarker.current.setLngLat(ll).addTo(m);
        m.flyTo({ center: ll, zoom: Math.max(m.getZoom(), 12), duration: 900 });
      },
      (err) => {
        setLocating(false);
        setLocMsg(err.code === err.PERMISSION_DENIED ? "הגישה למיקום חסומה בדפדפן." : "לא הצלחנו לאתר מיקום.");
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
        <div className="absolute left-3 flex flex-col items-start gap-2" style={{ top: "var(--map-controls-top, 0.75rem)" }}>
          {locMsg && (
            <p className="glass max-w-[200px] rounded-2xl px-3 py-2 text-xs text-danger" role="status">
              {locMsg}
            </p>
          )}
          <button onClick={locate} disabled={locating} className="glass rounded-full px-4 py-2.5 text-[13px] font-bold text-slate">
            {locating ? "מאתר…" : "המיקום שלי"}
          </button>
        </div>
      )}
    </div>
  );
}
