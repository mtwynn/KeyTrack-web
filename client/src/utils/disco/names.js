// Name and title helpers for DiscoSearch. Pure functions, no I/O.

// Lowercase, accent-free, "&" spelled out, punctuation collapsed to spaces.
export function normName(s) {
  return String(s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\$/g, "s")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

// Account-name noise that doesn't change who the artist is ("Subtronics
// Official", "the chainsmokers").
const NAME_NOISE = new Set(["official", "offical", "music", "musik", "soundcloud"]);

export function baseName(s) {
  const toks = normName(s).split(" ").filter(Boolean);
  while (toks.length > 1 && NAME_NOISE.has(toks[toks.length - 1])) toks.pop();
  if (toks.length > 1 && toks[0] === "the") toks.shift();
  return toks.join(" ");
}

// Space-free form, so "Kai Wachi", "kaiwachi" and "kai-wachi" compare equal.
export const compactName = (s) => baseName(s).replace(/ /g, "");

export function namesMatch(a, b) {
  const x = compactName(a);
  return !!x && x === compactName(b);
}

// True when `name` appears in `text` as whole words (or written without
// spaces), e.g. "Kai Wachi" in "Subtronics x Kai Wachi - Tidal".
export function containsName(text, name) {
  const want = baseName(name);
  if (!want) return false;
  const toks = normName(text).split(" ").filter(Boolean);
  const nt = want.split(" ");
  const compact = want.replace(/ /g, "");
  for (let i = 0; i < toks.length; i++) {
    if (nt.every((t, j) => toks[i + j] === t)) return true;
    let joined = "";
    for (let j = i; j < Math.min(toks.length, i + 4); j++) {
      joined += toks[j];
      if (joined === compact) return true;
      if (joined.length >= compact.length) break;
    }
  }
  return false;
}

// The parts of a title that describe its version: anything in () or [] plus
// the text after the last " - ".
export function versionSegments(title) {
  const t = String(title || "");
  const out = [];
  const re = /[([]([^)\]]*)[)\]]/g;
  let m;
  while ((m = re.exec(t))) out.push(m[1]);
  const i = t.lastIndexOf(" - ");
  if (i >= 0) out.push(t.slice(i + 3));
  return out;
}

// Order matters: the first match wins ("X Remix (VIP)" is a VIP).
const TYPE_RULES = [
  ["Mashup", /\bmash[\s-]?up\b/],
  ["Bootleg", /\bbootleg\b/],
  ["Flip", /\b(flip|refix)\b/],
  ["VIP", /\bvip\b/],
  ["Remix", /\b(remix|rmx|rework|re work|remake)\b/],
  ["Edit", /\b(edit|re edit)\b/],
  ["Extended", /\b(extended|club mix)\b/],
];
export const TRACK_TYPES = ["Original", "Remix", "VIP", "Flip", "Bootleg", "Edit", "Extended", "Mashup"];

export function trackType(title) {
  const segs = versionSegments(title).map((s) => normName(s));
  for (const [type, re] of TYPE_RULES) {
    for (const seg of segs) {
      // A radio edit is the official short version, not a DJ edit.
      if (type === "Edit" && /\bradio edit\b/.test(seg) && !/\bre edit\b/.test(seg)) continue;
      if (re.test(seg)) return type;
    }
  }
  return "Original";
}

// Bracketed credits that name a version ("(With Løve Remix)") aren't features.
const VERSION_WORDS = /\b(remix|rmx|edit|flip|refix|bootleg|vip|mix|rework|remake|mashup|version)\b/i;

// Title identity for "same track" checks: featured-artist credits dropped and
// " - Radio Edit" treated like "(Radio Edit)".
export function titleKey(title) {
  const s = String(title || "")
    .replace(/[([]\s*(feat|ft|featuring|with)\b[^)\]]*[)\]]/gi, (m) => (VERSION_WORDS.test(m) ? m : " "))
    .replace(/\s-\s(feat|ft|featuring)\b[^([]*/gi, " ")
    .replace(/\s(feat|ft|featuring)\.?\s[^([]*/gi, " ");
  return normName(s);
}

// Drop a leading "Artist - " from a SoundCloud title when the prefix credits
// one of `names` ("Subtronics x Kai Wachi - Tidal" -> "Tidal").
export function stripArtistPrefix(title, names) {
  const t = String(title || "");
  const i = t.indexOf(" - ");
  if (i <= 0) return t;
  const prefix = t.slice(0, i);
  return (names || []).some((n) => containsName(prefix, n)) ? t.slice(i + 3) : t;
}

// A SoundCloud upload posted by a label or promo channel rather than the artist
// themselves: the artist field or the "Artist - Title" prefix names someone
// else, and the uploader isn't credited anywhere in the title. `alsoCredited`
// adds names that count as the uploader (the artist an account is linked to).
export function isChannelUpload(track, alsoCredited) {
  const uploader = track && track.user && track.user.username;
  if (!uploader || !compactName(uploader)) return false;
  const title = String((track && track.title) || "");
  const names = [uploader, ...(alsoCredited || [])].filter((n) => compactName(n));
  const credited = (s) => names.some((n) => containsName(s, n));
  const meta = track.metadata_artist;
  if (meta && !credited(meta) && !credited(title)) return true;
  const i = title.indexOf(" - ");
  if (i > 0) {
    if (credited(title.slice(0, i))) return false;
    if (versionSegments(title).some(credited)) return false;
    return true;
  }
  return false;
}

export function parseSpotifyArtistId(url) {
  const m = /open\.spotify\.com\/(?:intl-[a-z-]+\/)?artist\/([0-9A-Za-z]{22})/.exec(String(url || ""));
  return m ? m[1] : null;
}

const SC_RESERVED = new Set(["discover", "search", "you", "stream", "pages", "settings", "upload", "charts", "mobile", "tags", "people", "jobs"]);

// Profile slug from a SoundCloud profile URL (not a track or set URL).
export function parseSoundcloudSlug(url) {
  const m = /^https?:\/\/(?:www\.|m\.)?soundcloud\.com\/([a-z0-9_-]+)\/?(?:[?#].*)?$/i.exec(String(url || "").trim());
  if (!m) return null;
  const slug = m[1].toLowerCase();
  return SC_RESERVED.has(slug) ? null : slug;
}
