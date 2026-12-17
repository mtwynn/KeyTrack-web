// Genre roll-up for DiscoSearch: raw genres from Spotify, MusicBrainz,
// SoundCloud tags and your crate tags collapse into the crate genre list, while
// the raw names stay around as searchable subgenres.

// The crate genre list: crate tags in the Library and DiscoSearch's genre
// sections both use it.
export const GENRES = [
  "House",
  "Tech House",
  "Deep House",
  "Bass House",
  "Progressive House",
  "Techno",
  "Trance",
  "Dubstep",
  "Melodic Dubstep",
  "Drum & Bass",
  "Trap",
  "Future Bass",
  "Hardstyle",
  "Electro",
  "Hip-Hop",
  "Pop",
  "R&B",
  "Rock",
  "Indie",
  "Ambient",
  "Lo-Fi",
  "Other",
];

// Most specific first: "melodic dubstep" must win over "dubstep", "electro
// house" over "house", "drum and bass" over anything with "bass".
const RULES = [
  ["Melodic Dubstep", /melodic (dubstep|bass)|chillstep/],
  ["Bass House", /bass house|g house|night bass|uk bass|fidget/],
  ["Tech House", /tech house|minimal tech/],
  ["Deep House", /deep house|melodic house|organic house|afro house/],
  ["Progressive House", /progressive house|big room/],
  ["Electro", /electro house|complextro|glitch hop|moombah|^electro$/],
  ["Future Bass", /future bass|kawaii|\bwave\b/],
  ["Drum & Bass", /drum (and|n) bass|\bdnb\b|\bd and b\b|liquid funk|liquid dnb|jump up|neurofunk|jungle/],
  ["Dubstep", /dubstep|riddim|tearout|brostep|deathstep|colou?r bass|wonky|experimental bass|wobble|bass music|metalstep|freeform bass/],
  ["Trap", /\btrap\b/],
  ["Rock", /post hardcore|hardcore punk|metalcore/],
  ["Hardstyle", /hardstyle|rawstyle|\bhardcore\b|gabber|hard dance/],
  ["Trance", /trance/],
  ["Techno", /techno|midtempo|\bacid\b/],
  ["House", /house|garage|bassline/],
  ["Lo-Fi", /lo fi|lofi|chillhop/],
  ["Ambient", /ambient|chillout|downtempo|\bchill\b/],
  ["Hip-Hop", /hip hop|\brap\b|drill|grime|boom bap/],
  ["R&B", /\br and b\b|\brnb\b|\bsoul\b/],
  ["Pop", /\bpop\b/],
  ["Rock", /\brock\b|\bmetal(core)?\b|\bpunk\b|\bemo\b|post hardcore/],
  ["Indie", /indie|bedroom/],
];

const norm = (s) =>
  String(s || "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

export function parentGenreOf(raw) {
  const g = norm(raw);
  if (!g) return null;
  const exact = GENRES.find((p) => norm(p) === g);
  if (exact) return exact;
  const hit = RULES.find(([, re]) => re.test(g));
  return hit ? hit[0] : null;
}

// Too broad to be worth showing as a subgenre.
const GENERIC = new Set([
  "edm",
  "electronic",
  "electronica",
  "electronic music",
  "dance",
  "dance and edm",
  "electronic dance music",
  "bass",
  "music",
  "other",
]);

/**
 * @param {Array<{name: string, weight: number, trusted?: boolean}>} weighted raw
 *   genres with weights. `trusted` marks genre vocabularies (Spotify,
 *   MusicBrainz, your own tags); untrusted free-form tags only show as
 *   subgenres when they're recognizably a genre.
 * @param {string|null} override parent genre the user picked, if any
 * @returns {{ primary: string, subs: string[], scored: boolean }} scored is false
 *   when nothing pointed at a genre and primary is just the "Other" fallback
 */
export function rollupGenres(weighted, override) {
  const parents = new Map();
  const raw = new Map();
  const trusted = new Set();
  (weighted || []).forEach(({ name, weight, trusted: t }) => {
    const key = norm(name);
    if (!key || !(weight > 0)) return;
    raw.set(key, (raw.get(key) || 0) + weight);
    if (t) trusted.add(key);
    const p = parentGenreOf(name);
    if (p) parents.set(p, (parents.get(p) || 0) + weight);
  });
  let primary = override && GENRES.includes(override) ? override : null;
  if (!primary) {
    let best = 0;
    parents.forEach((score, p) => {
      if (score > best) {
        best = score;
        primary = p;
      }
    });
  }
  const scored = !!primary;
  const subs = Array.from(raw.entries())
    .filter(([k]) => !GENERIC.has(k) && norm(primary) !== k && (trusted.has(k) || parentGenreOf(k)))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([k]) => k);
  return { primary: primary || "Other", subs, scored };
}

// Stable hue per parent genre, so a genre keeps its color everywhere.
export const genreHue = (g) => ((Math.max(0, GENRES.indexOf(g)) * 67 + 140) % 360);
