import type { CSSProperties } from "react";

/**
 * Brand mark: the round mouth of an ancient cistern (בור מים) seen from above,
 * its water rings read as topographic contour lines, crossed by a single trail.
 */
export function LogoMark({ size = 40, animated = false, className = "" }: { size?: number; animated?: boolean; className?: string }) {
  const draw = (delay: number, len = 260): CSSProperties | undefined =>
    animated
      ? { strokeDasharray: len, strokeDashoffset: len, animation: `draw 1.6s ${delay}s cubic-bezier(.22,1,.36,1) forwards` }
      : undefined;
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} className={className} aria-hidden="true">
      <circle cx="32" cy="32" r="31" fill="#293E43" />
      <path d="M32 6.5c13.6 0 25 10.9 25 25.3 0 14.2-11 25.7-25 25.7S7 46.3 7 32.1C7 17.7 18.4 6.5 32 6.5Z" fill="none" stroke="#DBC39D" strokeOpacity=".35" strokeWidth="1.3" style={draw(0.1)} />
      <path d="M32.6 13c10.5.3 18.4 8.6 18.2 19.1-.2 10.4-8.6 18.7-19 18.5-10.2-.2-17.9-8.9-17.6-19.1.3-10.3 8.2-18.8 18.4-18.5Z" fill="none" stroke="#DBC39D" strokeOpacity=".55" strokeWidth="1.3" style={draw(0.25)} />
      <path d="M31.6 19.6c7.2-.3 12.9 5.3 12.8 12.6 0 7-5.6 12.3-12.6 12.2-6.9-.1-12.2-5.7-12-12.5.2-6.6 5.3-12 11.8-12.3Z" fill="none" stroke="#DBC39D" strokeOpacity=".8" strokeWidth="1.3" style={draw(0.4)} />
      <ellipse cx="32" cy="32.2" rx="6.2" ry="5.8" fill="#DBC39D" />
      <path d="M14 58c4-6 4.5-10.5 9.5-13.5 4.5-2.7 6.8-6.2 8.5-12.3" fill="none" stroke="#DA525D" strokeWidth="3.2" strokeLinecap="round" style={draw(0.7, 60)} />
    </svg>
  );
}

export function Wordmark({ className = "", size = "text-xl" }: { className?: string; size?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <LogoMark size={30} />
      <span className={`font-display ${size} leading-none text-slate`}>
        אל בורות <span className="text-sienna">המים</span>
      </span>
    </span>
  );
}

/** The מוצ׳ילה — a premium technical hiking pack, drawn three-quarter front. */
export type BackpackTone = "red" | "green" | "water" | "sand" | "deep";

const PACK: Record<BackpackTone, { body: string; lid: string; pocket: string; strap: string; mat: string; band: string; side: string; hi: string }> = {
  red: { body: "#DA525D", lid: "#B43A46", pocket: "#293E43", strap: "#1D2D31", mat: "#DBC39D", band: "#788D65", side: "#788D65", hi: "#EE8E96" },
  green: { body: "#788D65", lid: "#5E7150", pocket: "#293E43", strap: "#1D2D31", mat: "#DBC39D", band: "#DA525D", side: "#DA525D", hi: "#A6B794" },
  water: { body: "#5FB3B1", lid: "#3F8F8D", pocket: "#293E43", strap: "#1D2D31", mat: "#FAF8F4", band: "#DA525D", side: "#DBC39D", hi: "#9BD5D4" },
  sand: { body: "#C9A672", lid: "#A9884F", pocket: "#293E43", strap: "#1D2D31", mat: "#FAF8F4", band: "#788D65", side: "#788D65", hi: "#E6D3B0" },
  deep: { body: "#293E43", lid: "#1D2D31", pocket: "#DA525D", strap: "#152225", mat: "#DBC39D", band: "#9BD5D4", side: "#788D65", hi: "#4D6970" },
};

export function Backpack({
  size = 64,
  muted = false,
  tone = "red",
  className = "",
  title,
}: {
  size?: number;
  muted?: boolean;
  tone?: BackpackTone;
  className?: string;
  title?: string;
}) {
  const c = muted
    ? { body: "#DDD6CA", lid: "#CFC7B9", pocket: "#C7C0B4", strap: "#B6AEA1", mat: "#EDE8DF", band: "#CBC3B5", side: "#D5CEC1", hi: "#EFEAE2" }
    : PACK[tone];
  return (
    <svg viewBox="0 0 120 140" width={size} height={(size * 140) / 120} className={className} role={title ? "img" : undefined} aria-hidden={title ? undefined : true}>
      {title && <title>{title}</title>}
      {/* haul loop */}
      <path d="M52 14c0-6 16-6 16 0" fill="none" stroke={c.strap} strokeWidth="3.2" strokeLinecap="round" />
      {/* shoulder straps peeking */}
      <path d="M30 34c-6 8-8 22-7 40" fill="none" stroke={c.strap} strokeWidth="6" strokeLinecap="round" />
      <path d="M90 34c6 8 8 22 7 40" fill="none" stroke={c.strap} strokeWidth="6" strokeLinecap="round" />
      {/* side bottle pocket */}
      <path d="M22 70c-4 0-6 3-6 7v26c0 5 3 8 8 8h6V70Z" fill={c.side} />
      <path d="M98 70c4 0 6 3 6 7v26c0 5-3 8-8 8h-6V70Z" fill={c.side} opacity=".85" />
      {/* main body */}
      <path d="M34 26h52c7 0 11 4 12 11l4 66c.5 9-5 15-14 15H32c-9 0-14.5-6-14-15l4-66c1-7 5-11 12-11Z" fill={c.body} />
      {/* subtle seam highlight */}
      <path d="M38 33h44" stroke={c.hi} strokeWidth="1.4" strokeLinecap="round" opacity=".7" />
      {/* lid */}
      <path d="M30 22c2-8 10-12 30-12s28 4 30 12l1 16c.3 4-2 6-6 6H35c-4 0-6.3-2-6-6Z" fill={c.lid} />
      <path d="M44 32h32" stroke={c.hi} strokeWidth="2" strokeLinecap="round" opacity=".8" />
      {/* lid straps + buckles */}
      <path d="M44 42v14M76 42v14" stroke={c.strap} strokeWidth="3.4" strokeLinecap="round" />
      <rect x="40.5" y="54" width="7" height="6" rx="1.6" fill={c.mat} />
      <rect x="72.5" y="54" width="7" height="6" rx="1.6" fill={c.mat} />
      {/* front pocket */}
      <path d="M36 70h48c3 0 5 2 5 5v22c0 7-4 11-11 11H42c-7 0-11-4-11-11V75c0-3 2-5 5-5Z" fill={c.pocket} />
      <path d="M40 78h40" stroke={c.mat} strokeWidth="1.4" strokeLinecap="round" opacity=".55" strokeDasharray="2 3" />
      {/* compression straps */}
      <path d="M22 64h76" stroke={c.strap} strokeWidth="2.6" opacity=".85" />
      {/* sleeping mat */}
      <rect x="24" y="116" width="72" height="17" rx="8.5" fill={c.mat} />
      <path d="M40 116v17M80 116v17" stroke={c.band} strokeWidth="3.4" />
      <ellipse cx="94" cy="124.5" rx="3" ry="8.5" fill={c.band} opacity=".35" />
    </svg>
  );
}

// ---------------- Landscape illustration ----------------
function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

const PALETTES: Record<string, { sky: string; sun: string; layers: string[] }> = {
  north: { sky: "#F2EADB", sun: "#DBC39D", layers: ["#C9C6A6", "#A3A57A", "#788D65", "#4A5030"] },
  center: { sky: "#F4ECDD", sun: "#E7C28A", layers: ["#D8CBB0", "#B9A684", "#8C8A63", "#293E43"] },
  desert: { sky: "#F6EBD6", sun: "#BB7125", layers: ["#DBC39D", "#DDB37A", "#C68A47", "#8A4F15"] },
  dusk: { sky: "#E9E2D3", sun: "#BB7125", layers: ["#B8BDB5", "#7D8C8E", "#4F6268", "#293E43"] },
};

export function paletteForRegion(region: string | null | undefined): keyof typeof PALETTES {
  if (region === "negev" || region === "arava") return "desert";
  if (region === "golan" || region === "galilee") return "north";
  if (region === "national") return "dusk";
  return "center";
}

export function Landscape({
  seed = 7,
  palette = "north",
  className = "",
  animated = false,
}: {
  seed?: number;
  palette?: keyof typeof PALETTES;
  className?: string;
  animated?: boolean;
}) {
  const p = PALETTES[palette];
  const r = rng(seed);
  const W = 1200,
    H = 600;
  const ridge = (base: number, amp: number, freq: number) => {
    const ph1 = r() * 10,
      ph2 = r() * 10,
      ph3 = r() * 10;
    const pts: string[] = [];
    for (let x = 0; x <= W; x += 20) {
      const t = x / W;
      const y =
        base +
        amp * Math.sin(t * freq + ph1) * 0.6 +
        amp * 0.3 * Math.sin(t * freq * 2.7 + ph2) +
        amp * 0.12 * Math.sin(t * freq * 7.3 + ph3);
      pts.push(`${x},${y.toFixed(1)}`);
    }
    return `M0,${H} L${pts.join(" L")} L${W},${H} Z`;
  };
  const sunX = 250 + r() * 700;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
      <rect width={W} height={H} fill={p.sky} />
      <circle cx={sunX} cy={170} r={62} fill={p.sun} opacity=".9" />
      {p.layers.map((fill, i) => (
        <path
          key={i}
          d={ridge(260 + i * 85, 70 - i * 8, 3 + i * 1.3)}
          fill={fill}
          style={
            animated
              ? { animation: `drift${i % 2} ${26 + i * 8}s ease-in-out infinite alternate`, transformOrigin: "center" }
              : undefined
          }
        />
      ))}
      {animated && (
        <style>{`@keyframes drift0{from{transform:translateX(-18px)}to{transform:translateX(18px)}}@keyframes drift1{from{transform:translateX(14px)}to{transform:translateX(-14px)}}`}</style>
      )}
    </svg>
  );
}
