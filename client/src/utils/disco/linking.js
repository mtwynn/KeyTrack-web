// Spotify <-> SoundCloud artist linking: evidence scoring and candidate
// merging. Pure; the network passes that gather evidence live in discoData.js.

import { compactName, namesMatch, parseSoundcloudSlug, parseSpotifyArtistId } from "./names";

// Evidence that auto-links an artist without review. The weaker variants of
// MusicBrainz, Wikidata and profile links are for cases where the record is
// ambiguous (one entry listing several Spotify profiles) and the names differ.
export const EVIDENCE = {
  musicbrainz: { label: "MusicBrainz", score: 98, strong: true },
  wikidata: { label: "Wikidata", score: 97, strong: true },
  profile: { label: "Spotify link on their SoundCloud profile", score: 100, strong: true },
  isrcName: { label: "Matching ISRC", score: 95, strong: true },
  profileLink: { label: "Spotify link on their SoundCloud profile", score: 85, strong: false },
  mbAmbiguous: { label: "MusicBrainz", score: 75, strong: false },
  wdAmbiguous: { label: "Wikidata", score: 72, strong: false },
  isrc: { label: "Matching ISRC", score: 55, strong: false },
  sameTrack: { label: "Same track in your library", score: 80, strong: false },
  inLibrary: { label: "In your SoundCloud library", score: 60, strong: false },
  exactName: { label: "Exact name", score: 40, strong: false },
};

const userMatchesName = (user, name) =>
  namesMatch(user.username, name) || (user.permalink && namesMatch(user.permalink, name));
export { userMatchesName };

/** Name matches between SoundCloud-only artists and Spotify artists in your library. */
export function libraryCandidates(artists) {
  const bySpName = new Map();
  artists.forEach((a) => {
    if (!a.spotifyId) return;
    const k = compactName(a.name);
    if (!k) return;
    if (!bySpName.has(k)) bySpName.set(k, []);
    bySpName.get(k).push(a);
  });
  const out = [];
  artists.forEach((s) => {
    if (s.spotifyId || !s.scUsers.length) return;
    const user = s.scUsers[0];
    const keys = new Set([compactName(user.username), compactName(user.permalink)].filter(Boolean));
    const matches = new Set();
    keys.forEach((k) => (bySpName.get(k) || []).forEach((a) => matches.add(a)));
    matches.forEach((a) => {
      const shared = Array.from(s.titles).some((t) => a.titles.has(t));
      out.push({
        spKey: a.key,
        user,
        evidence: shared ? ["exactName", "sameTrack"] : ["exactName", "inLibrary"],
      });
    });
  });
  return out;
}

/** ISRC pairs are strong only when the names agree too (labels upload many artists). */
export function isrcCandidates(isrcPairs, artists) {
  return (isrcPairs || [])
    .map(({ spKey, user }) => {
      const a = artists.get(spKey);
      if (!a) return null;
      return { spKey, user, evidence: [userMatchesName(user, a.name) ? "isrcName" : "isrc"] };
    })
    .filter(Boolean);
}

/** Spotify artist ids found in a SoundCloud user's web profiles. */
export function spotifyIdsFromProfiles(profiles) {
  const ids = new Set();
  (Array.isArray(profiles) ? profiles : (profiles && profiles.collection) || []).forEach((p) => {
    const id = parseSpotifyArtistId(p && (p.url || p.uri));
    if (id) ids.add(id);
  });
  return Array.from(ids);
}

/** The SoundCloud profiles and Spotify artist ids a MusicBrainz artist links to. */
export function mbLinksOf(mbArtist) {
  const slugs = new Set();
  const spotifyIds = new Set();
  ((mbArtist && mbArtist.urls) || []).forEach((u) => {
    const slug = parseSoundcloudSlug(u.url);
    if (slug) slugs.add(slug);
    const sp = parseSpotifyArtistId(u.url);
    if (sp) spotifyIds.add(sp);
  });
  return { slugs: Array.from(slugs), spotifyIds: Array.from(spotifyIds) };
}

// A MusicBrainz or Wikidata pair is trusted on its own only when the record is
// unambiguous (one entry, one profile on each side) or the names agree.
export const recordEvidence = (source, unambiguous, namesAgree) =>
  unambiguous || namesAgree
    ? source
    : source === "musicbrainz"
    ? "mbAmbiguous"
    : "wdAmbiguous";

/**
 * Wikidata rows -> Spotify/SoundCloud pairs, flagged unique when their item
 * lists exactly one of each.
 */
export function wikidataPairs(rows) {
  const items = new Map();
  (rows || []).forEach((r) => {
    if (!r || !r.item) return;
    if (!items.has(r.item)) items.set(r.item, { sp: new Set(), sc: new Set() });
    const it = items.get(r.item);
    if (r.spotifyId) it.sp.add(r.spotifyId);
    if (r.soundcloudSlug) it.sc.add(r.soundcloudSlug);
  });
  const out = [];
  items.forEach(({ sp, sc }) => {
    const unique = sp.size === 1 && sc.size === 1;
    sp.forEach((spotifyId) => sc.forEach((slug) => out.push({ spotifyId, slug, unique })));
  });
  return out;
}

/** SoundCloud user-search results that are an exact name match for the artist. */
export function searchCandidates(artist, users) {
  return (users || [])
    .filter((u) => u && u.id != null && userMatchesName({ username: u.username, permalink: u.permalink }, artist.name))
    .map((u) => ({ spKey: artist.key, user: u, evidence: ["exactName"] }));
}

const scoreOf = (evidence) => evidence.reduce((m, e) => Math.max(m, (EVIDENCE[e] || {}).score || 0), 0);
export const isStrong = (evidence) => evidence.some((e) => EVIDENCE[e] && EVIDENCE[e].strong);
// Evidence decides the order; a bigger account breaks near-ties.
export const candidateScore = (evidence, followers) =>
  scoreOf(evidence) + Math.min(15, Math.log10((followers || 0) + 1) * 3);

/**
 * Merge raw candidates into one ranked list per Spotify artist.
 * Dismissed users and users already linked to another artist are dropped.
 * @returns {Map<string, Array<{user, evidence: string[], score: number, strong: boolean}>>}
 */
export function mergeCandidates(raw, { dismissed = new Map(), linkedTo = new Map() } = {}) {
  const by = new Map();
  (raw || []).forEach(({ spKey, user, evidence }) => {
    if (!user || user.id == null) return;
    const uid = String(user.id);
    const owner = linkedTo.get(uid);
    if (owner && owner !== spKey) return;
    if ((dismissed.get(spKey) || new Set()).has(uid)) return;
    if (!by.has(spKey)) by.set(spKey, new Map());
    const m = by.get(spKey);
    const cur = m.get(uid);
    if (cur) {
      evidence.forEach((e) => !cur.evidence.includes(e) && cur.evidence.push(e));
      if (!cur.user.followers && user.followers) cur.user = { ...cur.user, ...user };
    } else {
      m.set(uid, { user: { ...user, id: uid }, evidence: evidence.slice() });
    }
  });
  const out = new Map();
  by.forEach((m, spKey) => {
    const list = Array.from(m.values()).map((c) => ({
      ...c,
      score: candidateScore(c.evidence, c.user.followers),
      strong: isStrong(c.evidence),
    }));
    list.sort((a, b) => b.score - a.score);
    out.set(spKey, list);
  });
  return out;
}

// Human-readable evidence chips for the review queue.
export const evidenceLabels = (evidence) =>
  Array.from(new Set((evidence || []).map((e) => (EVIDENCE[e] || {}).label).filter(Boolean)));

const VIA = [
  ["musicbrainz", "MusicBrainz"],
  ["wikidata", "Wikidata"],
  ["profile", "SoundCloud profile"],
  ["isrcName", "ISRC"],
];
// Where an automatic link came from, shown next to the account in the crate.
export const viaOf = (evidence) => (VIA.find(([e]) => (evidence || []).includes(e)) || [null, "DiscoSearch"])[1];

/**
 * Split merged candidates into automatic links and the review queue. Strong
 * evidence links on its own, except when two artists claim the same
 * SoundCloud account: then only a name match settles it, otherwise both go
 * to review. Artists that got a link leave the review queue, and an account
 * that linked to one artist isn't suggested for another.
 * @param {Map<string, Array>} merged output of mergeCandidates
 * @param {(key: string) => string} nameOf artist name by key
 */
export function decideLinks(merged, nameOf) {
  const claims = new Map();
  merged.forEach((list, spKey) =>
    list.forEach((c) => {
      if (!c.strong) return;
      if (!claims.has(c.user.id)) claims.set(c.user.id, []);
      claims.get(c.user.id).push(spKey);
    })
  );
  const autoLinks = new Map();
  const owner = new Map();
  merged.forEach((list, spKey) =>
    list.forEach((c) => {
      if (!c.strong) return;
      const owners = claims.get(c.user.id);
      if (owners.length > 1) {
        const named = owners.filter((k) => userMatchesName(c.user, nameOf(k)));
        if (named.length !== 1 || named[0] !== spKey) return;
      }
      if (!autoLinks.has(spKey)) autoLinks.set(spKey, []);
      autoLinks.get(spKey).push({ user: c.user, via: viaOf(c.evidence), evidence: c.evidence });
      owner.set(c.user.id, spKey);
    })
  );
  const review = new Map();
  merged.forEach((list, spKey) => {
    if (autoLinks.has(spKey)) return;
    const open = list.filter((c) => !owner.has(c.user.id));
    if (open.length) review.set(spKey, open.slice(0, 5));
  });
  return { autoLinks, review };
}

// A review candidate as saved on an artist's record. Every field has a value:
// Firestore rejects undefined.
export const reviewEntry = (c) => ({
  user: {
    id: String(c.user.id),
    urn: c.user.urn || `soundcloud:users:${c.user.id}`,
    username: c.user.username || "",
    permalink: c.user.permalink || "",
    permalinkUrl: c.user.permalinkUrl || "",
    avatar: c.user.avatar || null,
    followers: c.user.followers != null ? c.user.followers : null,
    uploads: c.user.uploads != null ? c.user.uploads : null,
  },
  evidence: (c.evidence || []).slice(),
  score: Math.round(c.score || 0),
});

const reviewSig = (list) =>
  (list || [])
    .map((c) => `${c.user && c.user.id}:${(c.evidence || []).slice().sort().join("+")}:${c.user && c.user.followers}`)
    .join(",");
/** Whether two saved review lists suggest the same accounts on the same evidence. */
export const sameReview = (a, b) => reviewSig(a) === reviewSig(b);

/**
 * The review queue from saved artist records: the candidates of artists with
 * no link yet, minus dismissed accounts and accounts linked to another artist.
 * @returns {Map<string, Array<{user, evidence: string[], score: number, artist: string}>>}
 */
export function reviewFromStored(stored) {
  const linked = new Set();
  stored.forEach((d) => (d.sc || []).forEach((s) => linked.add(String(s.id))));
  const out = new Map();
  stored.forEach((d, key) => {
    if (!Array.isArray(d.review) || !d.review.length) return;
    if ((d.sc && d.sc.length) || d.notOnSc) return;
    const dropped = new Set((d.dismissed || []).map(String));
    const list = d.review.filter((c) => {
      const id = c && c.user && c.user.id != null ? String(c.user.id) : null;
      return id && !dropped.has(id) && !linked.has(id);
    });
    if (list.length) out.set(key, list.map((c) => ({ ...c, artist: d.name || "" })));
  });
  return out;
}

// A SoundCloud account as saved in an artist's `sc` links.
export const storedLink = (user, via, at = Date.now()) => ({
  id: String(user.id),
  urn: user.urn || `soundcloud:users:${user.id}`,
  permalink: user.permalink || "",
  permalinkUrl: user.permalinkUrl || user.permalink_url || "",
  username: user.username || "",
  avatar: user.avatar || null,
  via,
  at,
});

/**
 * What a linking run changes on the saved records: new automatic links,
 * review lists that changed, and when each artist was checked and searched.
 * @param {Map<string, object>} stored the saved records the run started from
 * @param {{autoLinks: Map, review: Map, checked: string[], searched: string[]}} res runLinkPipeline's result
 * @returns {{docs: Map<string, object>, writes: Array<[string, object]>}} the records after the run, and the partial writes
 */
export function linkRunWrites(stored, res, { nameOf, now = Date.now() }) {
  const docs = new Map(stored);
  const writes = new Map();
  const put = (key, partial) => {
    const cur = docs.get(key) || {};
    const next = { ...(writes.get(key) || {}), ...partial };
    if (!cur.name && !next.name) {
      const name = nameOf(key);
      if (name) next.name = name;
    }
    writes.set(key, next);
    docs.set(key, { ...cur, ...next });
  };
  res.autoLinks.forEach((links, key) => {
    const cur = docs.get(key) || {};
    const have = new Set((cur.sc || []).map((s) => String(s.id)));
    const add = links.filter((l) => !have.has(String(l.user.id))).map((l) => storedLink(l.user, l.via, now));
    if (add.length) put(key, { sc: [...(cur.sc || []), ...add], notOnSc: false, review: [] });
  });
  res.review.forEach((list, key) => {
    const next = list.map(reviewEntry);
    if (!sameReview((docs.get(key) || {}).review, next)) put(key, { review: next });
  });
  // Saved candidates come back through every run, so a list the run dropped emptied out.
  stored.forEach((d, key) => {
    if (Array.isArray(d.review) && d.review.length && !res.review.has(key) && !writes.has(key)) {
      put(key, { review: [] });
    }
  });
  (res.checked || []).forEach((key) => put(key, { checkedAt: now }));
  (res.searched || []).forEach((key) => put(key, { searchedAt: now }));
  return { docs, writes: Array.from(writes.entries()) };
}
