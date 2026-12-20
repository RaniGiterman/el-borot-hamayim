// Photo-quality gate: licence, type, resolution and relevance — Wikimedia Commons only.
const REJECT =
  /(sign|signpost|שלט|map|מפה|memorial|אנדרטה|monument|plaque|לוח|board|panel|poster|כרזה|logo|סמל|emblem|סימון|marking|blaze|diagram|locator|location|chart|screenshot|stamp|בול|coat[_ ]of[_ ]arms|flag|דגל|building|city[_ ]?hall|עירייה|portrait)/i;
// Categories are checked with a narrower rule: Commons adds meta categories such as
// "Media with locations" or "Pages with maps" to ordinary landscape photos.
const REJECT_CAT = /(^|\|)\s*(signs|road signs|trail signs|signposts|maps|maps of|plaques|memorials|monuments|memorial plaques|logos|flags|coats of arms|diagrams|information boards)\b/i;
export const rejections = {};
const no = (why) => ((rejections[why] = (rejections[why] || 0) + 1), null);
const LICENCE_OK = /^(cc[ -]?by(-sa)?|cc0|public domain|pd|attribution$)/i;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** Wikimedia rate-limits bursts: space requests and retry with back-off. */
async function politeJson(getJson, url) {
  for (let i = 0; i < 4; i++) {
    try {
      await sleep(250 + i * 1500);
      return await getJson(url);
    } catch (e) {
      if (i === 3) throw e;
    }
  }
}
const strip = (h) => String(h || "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();

export function filePath(file, width) {
  return `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(file.replace(/ /g, "_"))}?width=${width}`;
}

/**
 * Checks a Commons file. Returns a photo record, or null when it fails any gate.
 * minWidth guards against tiny images being stretched into a hero.
 */
export async function vetCommonsFile(getJson, file, { minWidth = 900 } = {}) {
  const name = file.replace(/^(File|קובץ|Image):/i, "").replace(/ /g, "_");
  if (!/\.(jpe?g|webp)$/i.test(name)) return no("type");
  if (REJECT.test(name.replace(/_/g, " "))) return no("name");
  let page;
  try {
    const meta = await politeJson(
      getJson,
      `https://commons.wikimedia.org/w/api.php?action=query&format=json&prop=imageinfo&iiprop=size|mime|extmetadata&titles=${encodeURIComponent("File:" + name)}`,
    );
    page = Object.values(meta.query?.pages ?? {})[0];
  } catch {
    return no("request");
  }
  const info = page?.imageinfo?.[0];
  if (!info) return no("missing");
  const md = info.extmetadata || {};
  const licence = strip(md.LicenseShortName?.value);
  const desc = `${strip(md.ImageDescription?.value)} ${strip(md.ObjectName?.value)}`;
  const cats = strip(md.Categories?.value);
  if (!LICENCE_OK.test(licence)) return no(`licence:${licence.slice(0, 20)}`);
  if (!/image\/(jpeg|webp)/.test(info.mime || "")) return no("mime");
  if ((info.width || 0) < minWidth || (info.height || 0) < minWidth * 0.5) return no("small");
  if (REJECT.test(desc.slice(0, 400))) return no("description");
  if (REJECT_CAT.test(cats)) return no("category");
  const artist = strip(md.Artist?.value).replace(/^Own work\s*/i, "").slice(0, 60);
  return {
    url: filePath(name, 1280),
    small: filePath(name, 480),
    credit: [artist || "Wikimedia Commons", licence].filter(Boolean).join(" · "),
    ratio: +(info.width / info.height).toFixed(3),
  };
}

/** Lead image of a Wikipedia article, else the first vetted photo inside it. */
export async function photoFromWikipedia(getJson, titles) {
  for (const raw of titles) {
    const [lang, ...rest] = raw.includes(":") ? raw.split(":") : ["he", raw];
    const title = encodeURIComponent(rest.join(":").replace(/ /g, "_"));
    const candidates = [];
    try {
      const sum = await getJson(`https://${lang}.wikipedia.org/api/rest_v1/page/summary/${title}`);
      const f = fileFromUrl(sum.originalimage?.source);
      if (f) candidates.push(f);
    } catch {
      /* article missing */
    }
    try {
      const media = await getJson(`https://${lang}.wikipedia.org/api/rest_v1/page/media-list/${title}`);
      for (const it of media.items || []) if (it.type === "image" && it.title) candidates.push(it.title.replace(/^(File|קובץ):/i, ""));
    } catch {
      /* ignore */
    }
    for (const f of [...new Set(candidates)].slice(0, 8)) {
      const p = await vetCommonsFile(getJson, f);
      if (p) return p;
    }
  }
  return null;
}

export function fileFromUrl(u) {
  if (!u) return null;
  try {
    const parts = new URL(u).pathname.split("/").filter(Boolean);
    if (!parts.includes("commons")) return null; // local uploads: licence can't be verified here
    const i = parts.indexOf("thumb");
    const raw = i >= 0 ? parts[i + 3] : parts[parts.length - 1];
    return raw ? decodeURIComponent(raw).replace(/^\d+px-/, "") : null;
  } catch {
    return null;
  }
}

/** Candidate Commons file from OSM tags (image / wikimedia_commons). */
export function fileFromTags(t = {}) {
  if (t.wikimedia_commons && /^File:/i.test(t.wikimedia_commons)) return t.wikimedia_commons.slice(5);
  if (t.image && /upload\.wikimedia\.org\/wikipedia\/commons\//.test(t.image)) return fileFromUrl(t.image);
  return null;
}
