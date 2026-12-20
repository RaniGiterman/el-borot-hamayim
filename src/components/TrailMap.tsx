"use client";
import * as maplibregl from "maplibre-gl";
import type { GeoJSONSource, LngLatBoundsLike, Map as MLMap } from "maplibre-gl";
import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";
import { hasWebGL2, lineFeatures, pointFeatures, SELECTED_COLOUR, STATUS_COLOUR } from "@/lib/mapFeatures";
import type { BBox, Trail } from "@/lib/types";

const FallbackMap = dynamic(() => import("./FallbackMap"), { ssr: false, loading: () => <div className="absolute inset-0 skeleton" /> });

if (typeof window !== "undefined") {
  maplibregl.setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");
  if (maplibregl.getRTLTextPluginStatus() === "unavailable") maplibregl.setRTLTextPlugin("/maplibre/rtl-text.js", true).catch(() => {});
}

export const ISRAEL_BOUNDS: LngLatBoundsLike = [
  [34.25, 29.45],
  [35.9, 33.35],
];

const STYLE_URL = process.env.NEXT_PUBLIC_MAP_STYLE_URL || "https://tiles.openfreemap.org/styles/liberty";

export interface MapSelection {
  trailId: string | null;
  segmentId: string | null;
}

type Pad = { top: number; bottom: number; left: number; right: number };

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
  /** Show only routes the user has started or completed. */
  onlyCompleted?: boolean;
  fitPadding?: Pad;
}

/** Summer palette on the vector basemap; only big place names stay, so trails read clearly. */
function summerStyle(map: MLMap) {
  for (const l of map.getStyle().layers ?? []) {
    const id = l.id.toLowerCase();
    try {
      if (l.type === "symbol") {
        if (!/^(label_city|label_country|water_name|label_state)/.test(id)) map.setLayoutProperty(l.id, "visibility", "none");
        else {
          map.setPaintProperty(l.id, "text-color", "#3D5257");
          map.setPaintProperty(l.id, "text-halo-color", "rgba(250,248,244,.92)");
          map.setPaintProperty(l.id, "text-halo-width", 1.4);
        }
        continue;
      }
      if (l.type === "fill-extrusion" || (l.type === "line" && /(boundary|admin)/.test(id))) {
        map.setLayoutProperty(l.id, "visibility", "none");
        continue;
      }
      if (l.type === "background") map.setPaintProperty(l.id, "background-color", "#F3EEE4");
      else if (l.type === "fill" && id.includes("water")) map.setPaintProperty(l.id, "fill-color", "#9BD5D4");
      else if (l.type === "line" && /water|river|stream/.test(id)) map.setPaintProperty(l.id, "line-color", "#8ECFCD");
      else if (l.type === "fill" && /(wood|forest)/.test(id)) map.setPaintProperty(l.id, "fill-color", "#C4D3AE");
      else if (l.type === "fill" && /(park|grass|meadow|scrub|landcover)/.test(id)) map.setPaintProperty(l.id, "fill-color", "#DCE5C6");
      else if (l.type === "fill" && /(sand|beach|bare)/.test(id)) map.setPaintProperty(l.id, "fill-color", "#EBDCBD");
      else if (l.type === "fill" && /(residential|landuse|built)/.test(id)) map.setPaintProperty(l.id, "fill-color", "#EDE6D9");
      else if (l.type === "fill" && id.includes("building")) map.setPaintProperty(l.id, "fill-color", "#E5DCCB");
    } catch {
      /* expression-only paint keeps its default */
    }
  }
}

const statusColour: maplibregl.ExpressionSpecification = ["match", ["get", "status"], "done", STATUS_COLOUR.done, "progress", STATUS_COLOUR.progress, STATUS_COLOUR.todo];

export default function TrailMap(props: Props) {
  const [mode, setMode] = useState<"probe" | "vector" | "fallback">("probe");
  const [reason, setReason] = useState<string | null>(null);
  useEffect(() => {
    if (hasWebGL2()) setMode("vector");
    else {
      setReason("מפה בסיסית");
      setMode("fallback");
    }
  }, []);
  if (mode === "probe")
    return (
      <div className={props.className || "relative"}>
        <div className="absolute inset-0 skeleton" />
      </div>
    );
  if (mode === "fallback")
    return (
      <div className={props.className || "relative"}>
        <FallbackMap
          trails={props.trails}
          completed={props.completed}
          selection={props.selection}
          onSelect={props.onSelect}
          onViewChange={props.onViewChange}
          focus={props.focus}
          onlyMine={props.onlyCompleted}
          showPoints={props.showPoints}
          reason={reason}
          onRetry={() => (hasWebGL2() ? setMode("vector") : setReason("המכשיר עדיין לא תומך במפה המלאה — מוצגת מפה בסיסית"))}
        />
      </div>
    );
  return (
    <VectorMap
      {...props}
      onFail={(r) => {
        setReason(r);
        setMode("fallback");
      }}
    />
  );
}

function VectorMap({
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
  onFail,
}: Props & { onFail: (reason: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MLMap | null>(null);
  const [ready, setReady] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locMsg, setLocMsg] = useState<string | null>(null);
  const meMarker = useRef<maplibregl.Marker | null>(null);
  const padRef = useRef(fitPadding);
  padRef.current = fitPadding;
  const cb = useRef({ onSelect, onViewChange, onFail });
  cb.current = { onSelect, onViewChange, onFail };

  const lines = useMemo(() => lineFeatures(trails, completed, onlyCompleted), [trails, completed, onlyCompleted]);
  const points = useMemo(() => (showPoints ? pointFeatures(trails, completed, onlyCompleted) : { type: "FeatureCollection" as const, features: [] }), [trails, completed, showPoints, onlyCompleted]);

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
    } catch (e) {
      cb.current.onFail(`מפה בסיסית (${String((e as Error)?.message || "שגיאת תצוגה").slice(0, 40)})`);
      return;
    }
    mapRef.current = map;
    map.touchZoomRotate.disableRotation();
    const styleTimer = setTimeout(() => {
      if (!map.isStyleLoaded()) cb.current.onFail("מפה בסיסית — רקע המפה לא נטען");
    }, 15000);
    map.getCanvas().addEventListener("webglcontextlost", () => cb.current.onFail("מפה בסיסית — תצוגת המפה נעצרה"));

    map.on("load", () => {
      clearTimeout(styleTimer);
      summerStyle(map);

      map.addSource("trails", { type: "geojson", data: lines });
      const width = (thin: number, thick: number): maplibregl.ExpressionSpecification => ["interpolate", ["linear"], ["zoom"], 7, thin, 13, thick];
      const visible: maplibregl.FilterSpecification = ["any", ["==", ["get", "outline"], 0], [">=", ["zoom"], 9]];
      map.addLayer({ id: "trails-casing", type: "line", source: "trails", filter: visible, layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#FFFFFF", "line-width": width(3.4, 8) } });
      map.addLayer({ id: "trails-line", type: "line", source: "trails", filter: visible, layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": statusColour, "line-width": width(1.8, 4.5) } });
      map.addLayer({ id: "trails-glow", type: "line", source: "trails", filter: ["==", ["get", "segId"], "__none__"], layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": SELECTED_COLOUR, "line-width": width(10, 18), "line-opacity": 0.18, "line-blur": 4 } });
      map.addLayer({ id: "trails-selected", type: "line", source: "trails", filter: ["==", ["get", "segId"], "__none__"], layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": SELECTED_COLOUR, "line-width": width(3.6, 7) } });
      map.addLayer({ id: "trails-hit", type: "line", source: "trails", paint: { "line-color": "#000", "line-opacity": 0, "line-width": 20 } });

      map.addSource("points", { type: "geojson", data: points, cluster: true, clusterRadius: 42, clusterMaxZoom: 10 });
      map.addLayer({
        id: "clusters",
        type: "circle",
        source: "points",
        filter: ["has", "point_count"],
        paint: { "circle-color": "#DA525D", "circle-radius": ["step", ["get", "point_count"], 14, 20, 18, 100, 23, 400, 28], "circle-stroke-color": "#FFFFFF", "circle-stroke-width": 2.5 },
      });
      map.addLayer({ id: "cluster-count", type: "symbol", source: "points", filter: ["has", "point_count"], layout: { "text-field": ["get", "point_count_abbreviated"], "text-font": ["Noto Sans Bold"], "text-size": 13, "text-allow-overlap": true }, paint: { "text-color": "#FFFFFF" } });
      map.addLayer({
        id: "point",
        type: "circle",
        source: "points",
        filter: ["!", ["has", "point_count"]],
        paint: {
          "circle-color": statusColour,
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 7, ["case", ["==", ["get", "major"], 1], 7, 5], 14, ["case", ["==", ["get", "major"], 1], 10, 8]],
          "circle-stroke-color": "#FFFFFF",
          "circle-stroke-width": 2.5,
        },
      });
      map.addLayer({ id: "point-selected", type: "circle", source: "points", filter: ["==", ["get", "trailId"], "__none__"], paint: { "circle-color": SELECTED_COLOUR, "circle-radius": 11, "circle-stroke-color": "#FFFFFF", "circle-stroke-width": 3.5 } });

      map.addSource("track", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      map.addLayer({ id: "track", type: "line", source: "track", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": SELECTED_COLOUR, "line-width": 3.5, "line-dasharray": [1, 1.6] } });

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
          if (!map.queryRenderedFeatures(e.point, { layers: ["trails-hit", "point", "clusters"] }).length) cb.current.onSelect?.({ trailId: null, segmentId: null });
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

    return () => {
      clearTimeout(styleTimer);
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
    if (focus[0] === focus[2] && focus[1] === focus[3]) m.flyTo({ center: [focus[0], focus[1]], zoom: Math.max(m.getZoom(), 12.5), duration: 800 });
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
          el.style.cssText = "width:18px;height:18px;border-radius:50%;background:#293E43;box-shadow:0 0 0 4px #fff,0 0 0 12px rgba(41,62,67,.18)";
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
      {showControls && ready && (
        <div className="absolute left-3 flex flex-col items-start gap-2" style={{ top: "var(--map-controls-top, 0.75rem)" }}>
          {locMsg && (
            <p className="glass max-w-[200px] rounded-2xl px-3 py-2 text-xs text-danger" role="status">
              {locMsg}
            </p>
          )}
          <button onClick={locate} disabled={locating} className="glass rounded-full px-4 min-h-[44px] text-[13px] font-bold text-slate" aria-label="המיקום שלי">
            {locating ? "מאתר…" : "המיקום שלי"}
          </button>
        </div>
      )}
    </div>
  );
}
