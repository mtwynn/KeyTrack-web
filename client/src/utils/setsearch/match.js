// Set Search: find each tracklist entry on Spotify or SoundCloud. Candidates
// are scored out of 100 (title 0–40, artist 0–30, version −30…+25, sanity
// −50…+5); the best wins and ties go to Spotify. Search I/O is passed in, so
// the scoring is pure and testable.
import { normName, namesMatch, containsName, titleKey, trackType, versionSegments, stripArtistPrefix } from "../disco/names";
import { isLikelySet } from "../soundcloudCrates";
import { pickImage, scPaced } from "../disco/discoData";

export const MATCHED = 80;
export const CHECK = 55;

const VERSIONISH = /\b(remix|rmx|edit|flip|refix|bootleg|vip|mix|rework|remake|mashup|version|acoustic|instrumental|live|radio|extended|remaster(ed)?|slowed|sped up|reprise|piano|orchestral|stripped)\b/i;
// Parenthetical extras that name a different recording, not just the title.
const VERSION_EXTRA = /\b(acoustic|instrumental|piano|orchestral|stripped|live|slowed|sped up|reprise)\b/i;

// The song title inside a candidate's full title, without bracketed parts or
// a " - Version" suffix. Spotify only uses " - " for versions; SoundCloud
// titles may also start with "Artist - ".
export function songOf(fullTitle, credited, source) {
  let t = String(fullTitle || "");
  if (source === "spotify") {
    const i = t.indexOf(" - ");
    if (i > 0) t = t.slice(0, i);
  } else {
    t = stripArtistPrefix(t, credited);
    const i = t.lastIndexOf(" - ");
    if (i > 0) {
      const after = t.slice(i + 3);
      t = VERSIONISH.test(after) ? t.slice(0, i) : after;
    }
  }
  return t.replace(/\s*[([][^)\]]*[)\]]/g, "").trim();
}

export function spotifyCandidate(t) {
  return {
    source: "spotify",
    key: `sp:${t.id}`,
    fullTitle: t.name || "",
    artists: (t.artists || []).map((a) => a.name || ""),
    uploader: null,
    durationMs: t.duration_ms || null,
    isPlayable: t.is_playable,
    isLocal: !!t.is_local,
    raw: t,
  };
}

export function soundcloudCandidate(t) {
  const user = (t.user && t.user.username) || "";
  return {
    source: "soundcloud",
    key: `sc:${t.urn || t.id}`,
    fullTitle: t.title || "",
    artists: [user, t.metadata_artist, t.title].filter(Boolean),
    uploader: user,
    durationMs: t.duration || null,
    access: t.access || null,
    raw: t,
  };
}

// 40 same title; 30 same words in another order; 20 when one title leads the
// other ("Push It" for "Push It BBY TEST DRIVE") or most words overlap. A
// short title inside a longer one ("Lights" in "Lights Out") scores 0.
function titleScore(entry, cand) {
  const want = titleKey(entry.base);
  const got = titleKey(songOf(cand.fullTitle, [...entry.artists, ...entry.featured, cand.uploader].filter(Boolean), cand.source));
  if (!want || !got) return 0;
  if (want === got) return 40;
  const w = want.split(" ");
  const g = got.split(" ");
  const gs = new Set(g);
  const ws = new Set(w);
  const shared = [...ws].filter((x) => gs.has(x)).length;
  if (shared === ws.size && shared === gs.size) return 30;
  const leads = (a, b) => a.length < b.length && a.every((x, i) => b[i] === x);
  if (shared >= 2 && (leads(g, w) || leads(w, g))) return 20;
  return shared / new Set([...w, ...g]).size >= 0.6 ? 20 : 0;
}

function artistScore(entry, cand) {
  const hit = (n) => cand.artists.some((t) => namesMatch(t, n) || containsName(t, n));
  if (entry.artists.some(hit)) return 30;
  if (entry.featured.some(hit)) return 15;
  return 0;
}

function versionScore(entry, cand) {
  const segs = versionSegments(cand.fullTitle);
  const candType = trackType(cand.fullTitle);
  // ID remixes and DJ-only edits are matched to the released original.
  const wantType = entry.flags.idVersion ? "Original" : entry.type;
  const remixerHit = (r) => !!r && (segs.some((s) => containsName(s, r)) || (!!cand.uploader && namesMatch(cand.uploader, r)));
  let v;
  if (wantType === "Original") v = candType === "Original" ? 15 : -30;
  else if (remixerHit(entry.remixer)) v = candType === wantType ? 25 : candType !== "Original" ? 15 : -10;
  else if (!entry.remixer && candType === wantType) v = 20;
  else if (entry.baseVersion && remixerHit(entry.baseVersion.remixer) && candType !== "Original") v = 10;
  else v = candType === "Original" ? -10 : -30;
  const wanted = entry.extras.filter((x) => VERSION_EXTRA.test(x));
  const full = normName(cand.fullTitle);
  if (wanted.length) {
    if (!wanted.every((x) => full.includes(normName(x)))) v -= 25;
  } else if (VERSION_EXTRA.test(segs.join(" "))) {
    v -= 15;
  }
  return v;
}

function sanityScore(entry, cand) {
  if (cand.durationMs && cand.durationMs < 60 * 1000) return -10;
  if (cand.source === "soundcloud") {
    if (isLikelySet(cand.durationMs) || cand.access === "blocked") return -50;
    const official = [...entry.artists, entry.remixer].filter(Boolean).some((n) => namesMatch(cand.uploader, n));
    return (cand.access === "preview" ? -5 : 0) + (official ? 5 : 0);
  }
  if (cand.isLocal) return -50;
  if (cand.isPlayable === false) return -10;
  return 5;
}

export function scoreCandidate(entry, cand) {
  const score = titleScore(entry, cand) + artistScore(entry, cand) + versionScore(entry, cand) + sanityScore(entry, cand);
  return Math.max(0, Math.min(100, score));
}

export const statusFor = (score) => (score >= MATCHED ? "matched" : score >= CHECK ? "check" : "notFound");

const clean = (s) => String(s || "").replace(/["]/g, " ").replace(/\s+/g, " ").trim();

export function spotifyQueries(entry) {
  const artist = clean(entry.artists[0]);
  const extra = entry.remixer ? ` ${clean(entry.remixer)}` : "";
  const strict = `track:"${clean(entry.base)}"${artist ? ` artist:"${artist}"` : ""}${extra}`;
  const loose = `${clean(entry.base)} ${artist}${extra}`.trim();
  return [strict, loose];
}

export function soundcloudQuery(entry) {
  const by = entry.artists.slice(0, 2).map(clean).join(" ");
  const version = entry.remixer ? ` ${clean(entry.remixer)}` : entry.type !== "Original" && !entry.flags.idVersion ? ` ${entry.type}` : "";
  return `${by} ${clean(entry.base)}${version}`.trim().slice(0, 120);
}

export function spotifySnapshot(t) {
  const album = t.album || {};
  return {
    id: t.id,
    uri: t.uri || null,
    name: t.name || "",
    artists: (t.artists || []).map((a) => ({ id: a.id || null, name: a.name || "" })),
    image: pickImage(album.images || []) || null,
    durationMs: t.duration_ms || null,
    releaseDate: album.release_date || null,
    releaseDatePrecision: album.release_date_precision || null,
  };
}

export function soundcloudSnapshot(t) {
  const u = t.user || {};
  return {
    id: t.id != null ? t.id : null,
    urn: t.urn || null,
    title: t.title || "",
    permalink_url: t.permalink_url || null,
    uri: t.uri || null,
    sharing: t.sharing || null,
    secret_uri: t.secret_uri || null,
    secret_token: t.secret_token || null,
    artwork_url: t.artwork_url || null,
    duration: t.duration || null,
    access: t.access || null,
    display_date: t.display_date || null,
    release_date: t.release_date || null,
    created_at: t.created_at || null,
    user: {
      id: u.id != null ? u.id : null,
      urn: u.urn || null,
      username: u.username || "",
      permalink: u.permalink || null,
      permalink_url: u.permalink_url || null,
      avatar_url: u.avatar_url || null,
    },
  };
}

const snapshotOf = (cand) => (cand.source === "spotify" ? spotifySnapshot(cand.raw) : soundcloudSnapshot(cand.raw));

/**
 * Find one entry. Spotify is searched first (strict, then loose); SoundCloud
 * is searched for remixes, VIPs, flips, edits and bootlegs, and for anything
 * Spotify didn't match. Returns the stored match: { status, source, score,
 * track, alts }.
 */
export async function matchEntry(entry, { searchSpotify, searchSoundcloud }) {
  if (entry.flags.id) return { status: "id" };
  const seen = new Set();
  const scored = [];
  const add = (cands) =>
    cands.forEach((c) => {
      if (seen.has(c.key)) return;
      seen.add(c.key);
      scored.push({ cand: c, score: scoreCandidate(entry, c) });
    });
  const better = (x, b) => !b || x.score > b.score || (x.score === b.score && x.cand.source === "spotify" && b.cand.source !== "spotify");
  const best = () => scored.reduce((b, x) => (better(x, b) ? x : b), null);
  if (searchSpotify) {
    const [strict, loose] = spotifyQueries(entry);
    add((await searchSpotify(strict)).map(spotifyCandidate));
    if (!best() || best().score < MATCHED) add((await searchSpotify(loose)).map(spotifyCandidate));
  }
  const versioned = entry.type !== "Original" && !entry.flags.idVersion;
  if (searchSoundcloud && (versioned || !best() || best().score < MATCHED)) {
    add((await searchSoundcloud(soundcloudQuery(entry))).map(soundcloudCandidate));
  }
  const top = best();
  if (!top || top.score < CHECK) return { status: "notFound", score: top ? top.score : 0 };
  const status = statusFor(top.score);
  const alts =
    status === "check"
      ? scored
          .filter((x) => x !== top && x.score >= CHECK - 15)
          .sort((a, b) => b.score - a.score)
          .slice(0, 3)
          .map((x) => ({ source: x.cand.source, score: x.score, track: snapshotOf(x.cand) }))
      : [];
  return { status, source: top.cand.source, score: top.score, track: snapshotOf(top.cand), alts };
}

// Spotify reports an exhausted per-app quota as a 429 whose body says
// QUOTA_EXCEEDED. Retrying can't help, so it stops the import instead.
export class QuotaError extends Error {
  constructor() {
    super("Spotify quota exceeded");
    this.quota = true;
  }
}

const bodyText = (e) => {
  if (!e) return "";
  if (typeof e.response === "string") return e.response;
  if (typeof e.responseText === "string") return e.responseText;
  try {
    return JSON.stringify((e.response && e.response.data) || e.response || "");
  } catch (err) {
    return "";
  }
};
export const isQuotaError = (e) => {
  const status = e && (e.status || (e.response && e.response.status));
  return status === 429 && /QUOTA_EXCEEDED/.test(bodyText(e));
};

export function makeSpotifySearch(spotifyWebApi, spotifyRetry) {
  return async (q) => {
    const res = await spotifyRetry(async () => {
      try {
        return await spotifyWebApi.searchTracks(q, { limit: 10, market: "from_token" });
      } catch (e) {
        if (isQuotaError(e)) throw new QuotaError();
        throw e;
      }
    });
    return (res && res.tracks && res.tracks.items) || [];
  };
}

export function makeSoundcloudSearch(scFetch) {
  return async (q) => {
    const d = await scPaced(() => scFetch(`/soundcloud/search?q=${encodeURIComponent(q)}&limit=20`));
    const list = d && d.collection ? d.collection : Array.isArray(d) ? d : [];
    return list.filter(Boolean);
  };
}
