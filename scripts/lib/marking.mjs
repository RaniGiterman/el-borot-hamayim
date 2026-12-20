// Israeli trail blazes: OSM `osmc:symbol` = waycolor:background[:foreground[:foreground2]][:text...]
// e.g. "purple:white:purple_stripe" → white · purple · white. Never show the raw value to users.
export const COLOURS = {
  white: ["#FFFFFF", "לבן"],
  red: ["#DA525D", "אדום"],
  blue: ["#3E7CB1", "כחול"],
  green: ["#4E8A3E", "ירוק"],
  black: ["#2A2F31", "שחור"],
  orange: ["#E08A2B", "כתום"],
  purple: ["#8B5CB8", "סגול"],
  yellow: ["#E6B422", "צהוב"],
  brown: ["#8A5A2B", "חום"],
  gray: ["#8C9397", "אפור"],
  grey: ["#8C9397", "אפור"],
  gold: ["#C9A227", "זהב"],
};
const known = (c) => (c && COLOURS[c.toLowerCase()] ? c.toLowerCase() : null);

/** Returns { s: [hex,hex,hex], he: "לבן-סגול-לבן" } or null. */
export function parseMarking(tags = {}) {
  let names = null;
  const sym = tags["osmc:symbol"];
  if (sym) {
    const p = String(sym).split(":");
    const way = known(p[0]);
    const bg = known(p[1]);
    const fg = known((p[2] || "").split("_")[0]);
    const fg2 = known((p[3] || "").split("_")[0]);
    if (bg && fg) names = fg2 ? [bg, fg, fg2] : [bg, fg, bg];
    else if (way) names = way === "white" ? null : ["white", way, "white"];
  }
  if (!names && known(tags.colour)) names = ["white", known(tags.colour), "white"];
  return names ? fromNames(names) : null;
}

export function fromNames(names) {
  const n = names.map((x) => x.toLowerCase()).filter((x) => COLOURS[x]);
  if (n.length < 2) return null;
  return { s: n.map((x) => COLOURS[x][0]), he: n.map((x) => COLOURS[x][1]).join("-") };
}
