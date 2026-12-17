// View models for the DiscoSearch page and crates: pure functions that fold
// the artist index, your saved artist records, Spotify profiles, MusicBrainz
// genres, the review queue and the radar into what the UI renders.

import { rollupGenres } from "./genres";
import { RADAR_WINDOW_MS } from "./discoCache";
import { normName } from "./names";

export const SORTS = { affinity: "Most tracks", az: "A–Z", recent: "Recently added" };

const emptyIndexArtist = (key, d) => ({
  key,
  name: d.name || "",
  spotifyId: key.startsWith("sp:") ? key.slice(3) : null,
  scUsers: [],
  trackIds: new Set(),
  titles: new Set(),
  crates: new Set(),
  lastAddedAt: 0,
  rawGenres: new Map(),
  image: null,
});

// A playlist lends its genre to artists that have none of their own only when
// that genre clearly leads it (mixed playlists like Liked Songs don't).
const CRATE_MIN_VOTERS = 3;
const CRATE_LEAD_SHARE = 0.5;

/**
 * For artists with no genre signal of their own, the genre that leads the
 * playlists they're in. Each genred artist votes once per playlist.
 * @param {Map<string, {crates: Set<string>}>} artists index artists by key
 * @param {Map<string, {primary: string, scored: boolean}>} rolled genre per key
 * @returns {Map<string, string>} inferred parent genre by artist key
 */
export function inferFromCrates(artists, rolled) {
  const votes = new Map();
  artists.forEach((a, key) => {
    const r = rolled.get(key);
    if (!r || !r.scored) return;
    a.crates.forEach((c) => {
      if (!votes.has(c)) votes.set(c, new Map());
      const m = votes.get(c);
      m.set(r.primary, (m.get(r.primary) || 0) + 1);
    });
  });
  const lead = new Map();
  votes.forEach((m, c) => {
    let total = 0;
    let best = null;
    m.forEach((n, g) => {
      total += n;
      if (!best || n > best[1]) best = [g, n];
    });
    if (total >= CRATE_MIN_VOTERS && best[1] / total >= CRATE_LEAD_SHARE) lead.set(c, [best[0], best[1] / total]);
  });
  const out = new Map();
  artists.forEach((a, key) => {
    const r = rolled.get(key);
    if (r && r.scored) return;
    const score = new Map();
    a.crates.forEach((c) => {
      const l = lead.get(c);
      if (l) score.set(l[0], (score.get(l[0]) || 0) + l[1]);
    });
    let best = null;
    score.forEach((s, g) => {
      if (!best || s > best[1]) best = [g, s];
    });
    if (best) out.set(key, best[0]);
  });
  return out;
}

/**
 * @param {object} o
 * @param {Map} o.artists artist index
 * @param {Map<string, object>} o.stored saved artist records
 * @param {object} o.profiles Spotify profiles by artist id
 * @param {Map<string, Array>} o.mbGenres MusicBrainz genres by artist key
 * @param {Map<string, Array>} o.review review candidates by artist key
 */
export function buildArtistViews({ artists, stored, profiles = {}, mbGenres = new Map(), review = new Map() }) {
  const rollup = (a) => {
    const d = stored.get(a.key) || {};
    const prof = (a.spotifyId && profiles[a.spotifyId]) || null;
    const weighted = [];
    a.rawGenres.forEach((weight, name) => weighted.push({ name, weight }));
    // The artist's own genres lead; your crate tags (in rawGenres) nudge.
    ((prof && prof.genres) || []).forEach((name) => weighted.push({ name, weight: 3, trusted: true }));
    (mbGenres.get(a.key) || []).forEach((g) =>
      weighted.push({ name: g.name, weight: 1 + Math.min(g.count || 0, 5) / 5, trusted: true })
    );
    (d.tags || []).forEach((name) => weighted.push({ name, weight: 6, trusted: true }));
    return rollupGenres(weighted, d.genre || null);
  };
  const rolled = new Map();
  artists.forEach((a, key) => rolled.set(key, rollup(a)));
  const inferred = inferFromCrates(artists, rolled);

  const out = [];
  const add = (a, external, genre) => {
    const d = stored.get(a.key) || {};
    const prof = (a.spotifyId && profiles[a.spotifyId]) || null;
    const { primary, subs } = genre;
    const linked = Array.isArray(d.sc) ? d.sc : [];
    const isScOnly = a.key.startsWith("sc:");
    const scAccounts = isScOnly ? a.scUsers.slice(0, 1) : linked;
    const link = isScOnly
      ? "sconly"
      : linked.length
      ? "linked"
      : d.notOnSc
      ? "not"
      : review.has(a.key)
      ? "review"
      : "none";
    out.push({
      key: a.key,
      name: (prof && prof.name) || a.name || d.name || "",
      image: (prof && prof.image) || a.image || (linked[0] && linked[0].avatar) || null,
      spotifyId: a.spotifyId,
      scAccounts,
      libraryScUsers: a.scUsers,
      tracks: a.trackIds.size,
      playlists: a.crates.size,
      lastAddedAt: a.lastAddedAt,
      trackIds: a.trackIds,
      titles: a.titles,
      favorite: !!d.favorite,
      favoritedAt: d.favoritedAt || 0,
      hidden: !!d.hidden,
      tags: d.tags || [],
      genreOverride: d.genre || null,
      parent: inferred.get(a.key) || primary,
      subs,
      link,
      reviewCount: (review.get(a.key) || []).length,
      lastOpenedAt: d.lastOpenedAt || 0,
      followers: prof ? prof.followers : null,
      external: !!external,
    });
  };
  artists.forEach((a, key) => add(a, false, rolled.get(key)));
  // Favorites you starred from search live outside your library.
  stored.forEach((d, key) => {
    if (artists.has(key) || !d.favorite) return;
    const a = emptyIndexArtist(key, d);
    add(a, true, rollup(a));
  });
  return out;
}

const CMP = {
  affinity: (x, y) => y.tracks - x.tracks || x.name.localeCompare(y.name),
  az: (x, y) => x.name.localeCompare(y.name, undefined, { sensitivity: "base" }),
  recent: (x, y) => y.lastAddedAt - x.lastAddedAt || y.tracks - x.tracks,
};

export function matchesQuery(v, q) {
  const s = normName(q);
  if (!s) return true;
  return [v.name, v.parent, ...v.subs, ...v.tags].some((x) => normName(x).includes(s));
}

/** Filtered and sorted artists; favorites stay on top. */
export function filterArtists(views, { q = "", fav = false, showHidden = false, sort = "affinity" } = {}) {
  const cmp = CMP[sort] || CMP.affinity;
  return views
    .filter((v) => (showHidden ? v.hidden : !v.hidden))
    .filter((v) => !fav || v.favorite)
    .filter((v) => matchesQuery(v, q))
    .sort((x, y) => (y.favorite ? 1 : 0) - (x.favorite ? 1 : 0) || cmp(x, y));
}

/** Genre sections, biggest first (by tracks in your library); Other goes last. */
export function groupByGenre(list) {
  const groups = new Map();
  list.forEach((v) => {
    if (!groups.has(v.parent)) groups.set(v.parent, []);
    groups.get(v.parent).push(v);
  });
  const total = (arr) => arr.reduce((n, v) => n + v.tracks, 0);
  return Array.from(groups.entries()).sort(
    (p, q) =>
      (p[0] === "Other") - (q[0] === "Other") || total(q[1]) - total(p[1]) || p[0].localeCompare(q[0])
  );
}

/** New releases from favorites: last 30 days and newer than your last visit. */
export function newReleases(radar, viewsByKey, now = Date.now()) {
  return (radar || []).filter((r) => {
    const v = viewsByKey.get(r.artistKey);
    if (!v || !v.favorite || v.hidden) return false;
    return r.date >= now - RADAR_WINDOW_MS && r.date > (v.lastOpenedAt || 0);
  });
}

const startOfWeek = (ms) => {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
};

export function weekBucket(ms, now = Date.now()) {
  const thisWeek = startOfWeek(now);
  if (ms >= thisWeek) return "This week";
  if (ms >= thisWeek - 7 * 24 * 60 * 60 * 1000) return "Last week";
  return "Earlier";
}

/** Artists most often credited alongside this one. */
export function collaborators(items, selfIds, limit = 6) {
  const self = new Set(selfIds);
  const counts = new Map();
  (items || []).forEach((it) => {
    const artists = (it && it.track && it.track.artists) || [];
    if (!artists.some((a) => a && self.has(a.id))) return;
    artists.forEach((a) => {
      if (!a || !a.id || self.has(a.id)) return;
      const c = counts.get(a.id) || { id: a.id, name: a.name, n: 0 };
      c.n += 1;
      counts.set(a.id, c);
    });
  });
  return Array.from(counts.values())
    .sort((x, y) => y.n - x.n || x.name.localeCompare(y.name))
    .slice(0, limit);
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// "Dec 15" within the last few months, otherwise "Dec 2025".
export function shortDate(ms, now = Date.now()) {
  if (!ms) return "";
  const d = new Date(ms);
  return now - ms < 120 * 24 * 60 * 60 * 1000
    ? `${MONTHS[d.getMonth()]} ${d.getDate()}`
    : `${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

export function agoLabel(ms, now = Date.now()) {
  if (!ms) return "";
  const days = Math.floor((now - ms) / (24 * 60 * 60 * 1000));
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 7) return `${days}d ago`;
  if (days < 60) return `${Math.round(days / 7)}w ago`;
  if (days < 365) return `${Math.round(days / 30)}mo ago`;
  return `${Math.round(days / 365)}y ago`;
}

export const compactCount = (n) =>
  n == null ? "" : n >= 1e6 ? `${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(n >= 1e4 ? 0 : 1)}K` : String(n);
