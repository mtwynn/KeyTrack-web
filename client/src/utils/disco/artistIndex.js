// Builds the DiscoSearch artist index from the crates you already have.
// Pure: takes crate contents, returns artists. Loading lives in discoData.js.

import { isChannelUpload, namesMatch, stripArtistPrefix, titleKey, normName } from "./names";

export const LIKED_CRATE_ID = "__liked__";
export const spKey = (id) => `sp:${id}`;
export const scKey = (id) => `sc:${id}`;
export const isScKey = (key) => typeof key === "string" && key.startsWith("sc:");

const VARIOUS = new Set(["various artists", "various", "va"]);
const CRATE_TAG_CAP = 3;
const toMs = (v) => {
  const t = Date.parse(v || "");
  return Number.isFinite(t) ? t : 0;
};

// SoundCloud tag_list: space separated, multi-word tags in double quotes.
export function parseTagList(tagList) {
  const out = [];
  const re = /"([^"]+)"|(\S+)/g;
  let m;
  const s = String(tagList || "");
  while ((m = re.exec(s))) {
    const tag = (m[1] || m[2] || "").trim();
    if (tag && tag.length <= 40) out.push(tag);
  }
  return out;
}

export function scUserRef(user) {
  return {
    id: String(user.id),
    urn: user.urn || `soundcloud:users:${user.id}`,
    username: user.username || "",
    permalink: user.permalink || "",
    permalinkUrl: user.permalink_url || "",
    avatar: user.avatar_url ? user.avatar_url.replace("-large", "-t300x300") : null,
    followers: user.followers_count != null ? user.followers_count : null,
    uploads: user.track_count != null ? user.track_count : null,
  };
}

// The uploader copy embedded in a track carries unreliable follower and upload
// counts (often another account's), so library-derived refs leave them out.
const libraryUserRef = (user) => ({ ...scUserRef(user), followers: null, uploads: null });

/**
 * @param {object} o
 * @param {Array<{id:string,name:string,items:Array}>} o.spotifyCrates playlist-item shaped crates
 * @param {Array<{id:string,name:string,tracks:Array}>} o.scCrates SoundCloud crates (id is the Library uid, "sc:<id>")
 * @param {Set<string>} o.hiddenCrateIds crates to leave out
 * @param {Object<string,string[]>} o.crateGenres your crate genre tags by crate id
 * @param {Map<string,string>} o.scLinks SoundCloud user id -> artist key it's linked to
 * @param {Map<string,string>} o.names fallback names by artist key
 */
export function buildArtistIndex({
  spotifyCrates = [],
  scCrates = [],
  hiddenCrateIds = new Set(),
  crateGenres = {},
  scLinks = new Map(),
  names = new Map(),
}) {
  const artists = new Map();
  const libSpotifyIds = new Set();
  const libScUrns = new Set();
  const isrcToSp = new Map();
  const scIsrc = [];

  const ensure = (key, name) => {
    let a = artists.get(key);
    if (!a) {
      a = {
        key,
        name: name || "",
        spotifyId: key.startsWith("sp:") ? key.slice(3) : null,
        scUsers: [],
        trackIds: new Set(),
        titles: new Set(),
        crates: new Set(),
        lastAddedAt: 0,
        rawGenres: new Map(),
        image: null,
      };
      artists.set(key, a);
    } else if (!a.name && name) {
      a.name = name;
    }
    return a;
  };
  const addGenre = (a, g, w) => {
    const k = String(g || "").trim();
    if (k) a.rawGenres.set(k, (a.rawGenres.get(k) || 0) + w);
  };
  // A crate's genre describes the whole crate, not each artist in it, so it
  // counts once per crate and saturates: many tagged crates can't drown out
  // the artist's own genres.
  const crateTags = new Map();
  const tagCrate = (a, g) => {
    if (!crateTags.has(a)) crateTags.set(a, new Map());
    const m = crateTags.get(a);
    m.set(g, (m.get(g) || 0) + 1);
  };
  const addScUser = (a, user) => {
    const id = String(user.id);
    if (!a.scUsers.some((u) => u.id === id)) a.scUsers.push(libraryUserRef(user));
    if (!a.image && user.avatar_url) a.image = libraryUserRef(user).avatar;
  };

  spotifyCrates.forEach((crate) => {
    if (!crate || hiddenCrateIds.has(crate.id)) return;
    const cg = crateGenres[crate.id] || [];
    const tagged = new Set();
    (crate.items || []).forEach((item) => {
      const t = item && item.track;
      if (!t || !t.id || t.is_local || t.type === "episode") return;
      libSpotifyIds.add(t.id);
      const added = toMs(item.added_at);
      const tk = titleKey(t.name);
      const isrc = t.external_ids && t.external_ids.isrc;
      (t.artists || []).forEach((ar) => {
        if (!ar || !ar.id || VARIOUS.has(normName(ar.name))) return;
        const a = ensure(spKey(ar.id), ar.name);
        a.trackIds.add(t.id);
        if (tk) a.titles.add(tk);
        a.crates.add(crate.id);
        if (added > a.lastAddedAt) a.lastAddedAt = added;
        if (!tagged.has(a.key)) {
          tagged.add(a.key);
          cg.forEach((g) => tagCrate(a, g));
        }
        if (isrc) {
          if (!isrcToSp.has(isrc)) isrcToSp.set(isrc, new Set());
          isrcToSp.get(isrc).add(a.key);
        }
      });
    });
  });

  scCrates.forEach((crate) => {
    if (!crate || hiddenCrateIds.has(crate.id)) return;
    const cg = crateGenres[crate.id] || [];
    const tagged = new Set();
    (crate.tracks || []).forEach((t) => {
      if (!t || !t.user || t.user.id == null) return;
      libScUrns.add(t.urn || `soundcloud:tracks:${t.id}`);
      // Label and promo-channel uploads don't make the uploader an artist.
      if (isChannelUpload(t)) return;
      const uid = String(t.user.id);
      const linked = scLinks.get(uid);
      const a = ensure(linked || scKey(uid), (linked && names.get(linked)) || t.user.username);
      addScUser(a, t.user);
      a.trackIds.add(t.urn || `soundcloud:tracks:${t.id}`);
      const tk = titleKey(stripArtistPrefix(t.title, [t.user.username, a.name]));
      if (tk) a.titles.add(tk);
      a.crates.add(crate.id);
      const added = toMs(t.__addedAt || t.created_at);
      if (added > a.lastAddedAt) a.lastAddedAt = added;
      if (t.genre) addGenre(a, t.genre, 1);
      // An artist tagging their own name isn't a genre ("RL Grime" isn't grime).
      parseTagList(t.tag_list)
        .filter((g) => !namesMatch(g, t.user.username) && !namesMatch(g, a.name))
        .forEach((g) => addGenre(a, g, 0.5));
      if (!tagged.has(a.key)) {
        tagged.add(a.key);
        cg.forEach((g) => tagCrate(a, g));
      }
      if (t.isrc) scIsrc.push({ isrc: t.isrc, user: t.user });
    });
  });

  crateTags.forEach((m, a) => m.forEach((n, g) => addGenre(a, g, Math.min(CRATE_TAG_CAP, n))));

  // ISRC pairs: the same recording in your Spotify and SoundCloud libraries.
  const isrcPairs = [];
  const seenPair = new Set();
  scIsrc.forEach(({ isrc, user }) => {
    (isrcToSp.get(isrc) || []).forEach((spk) => {
      const id = `${spk}|${user.id}`;
      if (seenPair.has(id)) return;
      seenPair.add(id);
      isrcPairs.push({ spKey: spk, user: libraryUserRef(user) });
    });
  });

  return { artists, libSpotifyIds, libScUrns, isrcPairs };
}
