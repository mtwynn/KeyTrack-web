// DiscoSearch network loaders: your library's crates, Spotify artist
// profiles, discographies, the new-release radar and artist search. Pure
// assembly lives in artistIndex.js / discography.js; this file does the I/O.

import axios from "axios";

import { cachedItems, cacheItems, fetchPlaylistItems, loadLikedSongs } from "../artworkIndex";
import { idbGet, idbSet } from "../crateStore";
import { fetchScTracks, fetchSoundcloudCrates, isLikelySet } from "../soundcloudCrates";
import { LIKED_CRATE_ID, scUserRef } from "./artistIndex";
import { isCompilationAppearance, selectDiscographyTracks, editsByOthers } from "./discography";
import { DAY, RADAR_WINDOW_MS, openTable, readRecord, writeRecord } from "./discoCache";
import { stripArtistPrefix, titleKey, trackType } from "./names";

// --- pacing -----------------------------------------------------------------
// SoundCloud allows roughly 100 API requests a minute; DiscoSearch stays under
// it so crates, analysis and linking can all run at once.
const SC_GAP_MS = 750;
let scNextSlot = 0;
export function scPaced(fn) {
  const now = Date.now();
  const slot = Math.max(now, scNextSlot);
  scNextSlot = slot + SC_GAP_MS;
  const wait = slot - now;
  return (wait > 0 ? new Promise((r) => setTimeout(r, wait)) : Promise.resolve()).then(fn);
}

export const discoPost = (base, path, body) =>
  axios.post(base + path, body, { timeout: 29000 }).then((r) => r.data);

const statusOf = (e) => (e && e.status) || (e && e.response && e.response.status) || 0;
const listOf = (d) => (d && d.collection ? d.collection : Array.isArray(d) ? d : []);

// --- library ------------------------------------------------------------------

// The SoundCloud fields DiscoSearch reads, so cached likes stay small.
export function slimScTrack(t) {
  if (!t) return null;
  const u = t.user || {};
  return {
    id: t.id,
    urn: t.urn,
    kind: t.kind,
    title: t.title,
    genre: t.genre,
    tag_list: t.tag_list,
    created_at: t.created_at,
    display_date: t.display_date,
    release_date: t.release_date,
    metadata_artist: t.metadata_artist,
    isrc: t.isrc,
    duration: t.duration,
    artwork_url: t.artwork_url,
    permalink_url: t.permalink_url,
    uri: t.uri,
    access: t.access,
    sharing: t.sharing,
    secret_uri: t.secret_uri,
    user: {
      id: u.id,
      urn: u.urn,
      username: u.username,
      permalink: u.permalink,
      permalink_url: u.permalink_url,
      avatar_url: u.avatar_url,
      followers_count: u.followers_count,
    },
  };
}

const SC_FEED_TTL = 12 * 60 * 60 * 1000;

/**
 * Every crate that feeds the artist index: your own and collaborative Spotify
 * playlists plus Liked Songs, and your SoundCloud playlists, likes and reposts.
 * Hidden crates are skipped. Reuses the Library's and Artwork Explorer's crate
 * caches, so crates you've opened before cost nothing.
 */
export async function loadLibrarySources({
  spotifyWebApi,
  spotifyRetry,
  playlists,
  userId,
  scFetch,
  crateMeta,
  onProgress,
  cancelRef,
}) {
  const meta = crateMeta || {};
  const hiddenCrateIds = new Set(Object.keys(meta).filter((k) => meta[k] && meta[k].hidden));
  const crateGenres = {};
  Object.keys(meta).forEach((k) => {
    const g = meta[k] && meta[k].genres;
    if (Array.isArray(g) && g.length) crateGenres[k] = g;
  });

  const own = (playlists || []).filter(
    (p) =>
      p &&
      p.id &&
      !hiddenCrateIds.has(p.id) &&
      (p.collaborative || (p.owner && p.owner.id === userId))
  );
  const spSources = [
    { id: LIKED_CRATE_ID, name: "Liked Songs", snapshot_id: null },
    ...own.map((p) => ({ id: p.id, name: p.name || "", snapshot_id: p.snapshot_id })),
  ];

  let scSources = [];
  if (scFetch) {
    const crates = await fetchSoundcloudCrates(scFetch).catch(() => []);
    scSources = crates
      .map((c) => ({ ...c, uid: "sc:" + c.id }))
      .filter((c) => !hiddenCrateIds.has(c.uid));
  }

  const total = spSources.length + scSources.length;
  let done = 0;
  const tick = (name) => {
    done += 1;
    if (onProgress) onProgress({ phase: "crates", done, total, name });
  };
  if (onProgress) onProgress({ phase: "crates", done: 0, total, name: "" });

  const loadSpotify = async (src) => {
    if (src.id === LIKED_CRATE_ID) return loadLikedSongs(spotifyWebApi, spotifyRetry);
    const cached = await cachedItems(src.id, src.snapshot_id);
    if (cached) return cached;
    const items = await fetchPlaylistItems(spotifyWebApi, spotifyRetry, src.id);
    await cacheItems(src.id, src.snapshot_id, items);
    return items;
  };

  const loadSoundcloud = async (c) => {
    if (c.kind === "likes" || c.kind === "reposts") {
      const recKey = c.kind === "likes" ? "sc-likes" : "sc-reposts";
      const rec = await readRecord(recKey, null);
      if (rec && rec.tracks && Date.now() - rec.at < SC_FEED_TTL) return rec.tracks;
      const path =
        c.kind === "likes" ? "/soundcloud/me/likes/tracks?limit=200" : "/soundcloud/me/reposts?limit=200";
      const tracks = (await fetchScTracks(scFetch, path)).map(slimScTrack).filter(Boolean);
      await writeRecord(recKey, { at: Date.now(), tracks });
      return tracks;
    }
    // Same cache entry and shape the Library uses for this crate.
    const key = `sc:${c.uid}`;
    const version = c.count != null ? `n${c.count}` : null;
    if (version) {
      const rec = await idbGet(key);
      if (rec && rec.__v === version && rec.data && rec.data.tracks) return rec.data.tracks;
    }
    const tracks = await fetchScTracks(
      scFetch,
      "/soundcloud/playlists/" + encodeURIComponent(c.id) + "/tracks?limit=200"
    );
    if (version) await idbSet(key, { __v: version, data: { tracks } });
    return tracks;
  };

  const spotifyCrates = [];
  const scCrates = [];
  const jobs = [
    ...spSources.map((src) => async () => {
      try {
        const items = await loadSpotify(src);
        spotifyCrates.push({ id: src.id, name: src.name, items });
      } catch (e) {
        console.warn("DiscoSearch: skipped crate", src.name, e && e.message);
      }
      tick(src.name);
    }),
    ...scSources.map((c) => async () => {
      try {
        const tracks = await loadSoundcloud(c);
        scCrates.push({ id: c.uid, name: c.name, tracks });
      } catch (e) {
        console.warn("DiscoSearch: skipped SoundCloud crate", c.name, e && e.message);
      }
      tick(c.name);
    }),
  ];
  let cursor = 0;
  const worker = async () => {
    while (cursor < jobs.length) {
      if (cancelRef && cancelRef.current) return;
      await jobs[cursor++]();
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, jobs.length) }, worker));

  return { spotifyCrates, scCrates, hiddenCrateIds, crateGenres };
}

// --- Spotify artist profiles -----------------------------------------------

const PROFILE_TTL = 30 * DAY;

export function pickImage(images, target = 320) {
  const list = (images || []).filter((i) => i && i.url);
  if (!list.length) return null;
  const w = (i) => (typeof i.width === "number" ? i.width : 0);
  const sorted = [...list].sort((a, b) => Math.abs(w(a) - target) - Math.abs(w(b) - target));
  return sorted[0].url;
}

const profileOf = (a) => ({
  name: a.name || "",
  image: pickImage(a.images),
  genres: a.genres || [],
  followers: a.followers && typeof a.followers.total === "number" ? a.followers.total : null,
});

/** Names, photos and genres for Spotify artists, cached for 30 days. */
export async function loadProfiles({ spotifyIds, spotifyWebApi, spotifyRetry, onProgress, cancelRef }) {
  const table = await openTable("profiles");
  const missing = Array.from(new Set(spotifyIds)).filter((id) => id && !table.get(id, PROFILE_TTL));
  for (let i = 0; i < missing.length; i += 50) {
    if (cancelRef && cancelRef.current) break;
    const ids = missing.slice(i, i + 50);
    try {
      const res = await spotifyRetry(() => spotifyWebApi.getArtists(ids));
      (res.artists || []).forEach((a) => a && a.id && table.set(a.id, profileOf(a)));
    } catch (e) {
      console.warn("DiscoSearch: artist profile batch failed", e && e.message);
    }
    if (onProgress) onProgress({ phase: "profiles", done: Math.min(i + 50, missing.length), total: missing.length });
    if (i % 500 === 450) await table.flush();
  }
  await table.flush();
  return table.all();
}

// --- discographies -------------------------------------------------------

async function artistAlbums(spotifyWebApi, spotifyRetry, spotifyId, groups, limit) {
  const opts = { include_groups: groups, limit, market: "from_token" };
  let res;
  try {
    res = await spotifyRetry(() => spotifyWebApi.getArtistAlbums(spotifyId, opts));
  } catch (e) {
    // Apps without extended quota get smaller pages.
    if (statusOf(e) !== 400 || limit <= 10) throw e;
    res = await spotifyRetry(() => spotifyWebApi.getArtistAlbums(spotifyId, { ...opts, limit: 10 }));
  }
  return res;
}

async function allArtistAlbums(spotifyWebApi, spotifyRetry, spotifyId) {
  const first = await artistAlbums(spotifyWebApi, spotifyRetry, spotifyId, "album,single,appears_on", 50);
  const list = [...(first.items || [])];
  let next = first.next;
  for (let guard = 0; next && guard < 60; guard++) {
    const url = next;
    const page = await spotifyRetry(() => spotifyWebApi.getGeneric(url));
    list.push(...(page.items || []));
    next = page.next;
  }
  return list;
}

async function fullAlbums(spotifyWebApi, spotifyRetry, ids) {
  const out = [];
  for (let i = 0; i < ids.length; i += 20) {
    const batch = ids.slice(i, i + 20);
    const res = await spotifyRetry(() => spotifyWebApi.getAlbums(batch, { market: "from_token" }));
    for (const al of res.albums || []) {
      if (!al || !al.tracks) continue;
      let next = al.tracks.next;
      for (let guard = 0; next && guard < 20; guard++) {
        const url = next;
        const page = await spotifyRetry(() => spotifyWebApi.getGeneric(url));
        al.tracks.items.push(...(page.items || []));
        next = page.next;
      }
      out.push(al);
    }
  }
  return out;
}

export async function fetchAudioFeatures(spotifyWebApi, spotifyRetry, ids) {
  const out = [];
  for (let i = 0; i < ids.length; i += 100) {
    const batch = ids.slice(i, i + 100);
    try {
      const res = await spotifyRetry(() => spotifyWebApi.getAudioFeaturesForTracks(batch));
      out.push(...(res.audio_features || []).filter(Boolean));
    } catch (e) {
      const s = statusOf(e);
      if (s === 403 || s === 404) break;
      console.warn("DiscoSearch: audio features batch failed", e && e.message);
    }
  }
  return out;
}

/** Everything the artist released or appears on, collapsed to one row per title. */
export async function fetchSpotifyDiscography({ spotifyId, spotifyWebApi, spotifyRetry }) {
  const albums = await allArtistAlbums(spotifyWebApi, spotifyRetry, spotifyId);
  const wanted = Array.from(
    new Set(albums.filter((al) => !isCompilationAppearance(al, spotifyId)).map((al) => al.id))
  );
  const full = await fullAlbums(spotifyWebApi, spotifyRetry, wanted);
  const items = selectDiscographyTracks(spotifyId, full);
  const features = await fetchAudioFeatures(
    spotifyWebApi,
    spotifyRetry,
    items.map((it) => it.track.id)
  );
  return { items, features };
}

/** Every upload on the given SoundCloud accounts. */
export async function fetchScUploads(scFetch, urns) {
  const out = [];
  for (const urn of urns) {
    const tracks = await scPaced(() =>
      fetchScTracks(scFetch, `/soundcloud/users/${encodeURIComponent(urn)}/tracks?limit=200`)
    );
    out.push(...tracks.map(slimScTrack).filter(Boolean));
  }
  return out;
}

/** Other people's remixes, flips, bootlegs and edits of the artist. */
export async function fetchEditsByOthers(scFetch, name, ownUserIds) {
  const res = await scPaced(() =>
    scFetch(`/soundcloud/search?q=${encodeURIComponent(name)}&limit=200&access=all`)
  );
  return editsByOthers(listOf(res).map(slimScTrack).filter(Boolean), name, ownUserIds);
}

// --- new-release radar -----------------------------------------------------

const RADAR_TTL = 6 * 60 * 60 * 1000;
const RADAR_TABLE = "radar-v2";

// Date-only strings ("2026-12-04") are calendar days in your own time zone,
// not UTC midnight, which is the day before across the Americas.
export const dayMs = (d) => {
  const s = String(d || "");
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (m) return new Date(+m[1], +m[2] - 1, +m[3]).getTime();
  const t = Date.parse(s);
  return Number.isFinite(t) ? t : 0;
};

const versionKey = (title) => `${titleKey(title)}|${trackType(title)}`;

// A SoundCloud upload of something that's also out on Spotify shows once, as
// the Spotify release (same rule as the discography crates).
export function dropScCopies(spotifyReleases, scReleases) {
  const onSpotify = new Set(spotifyReleases.flatMap((r) => r.trackKeys || []));
  return scReleases.filter((r) => !onSpotify.has(versionKey(r.title)));
}

// One entry per release, crediting every favorite on it.
export function mergeByRelease(list) {
  const byId = new Map();
  list.forEach((r) => {
    const cur = byId.get(r.id);
    if (cur) {
      if (!cur.artistKeys.includes(r.artistKey)) cur.artistKeys.push(r.artistKey);
    } else {
      byId.set(r.id, { ...r, artistKeys: [r.artistKey] });
    }
  });
  return Array.from(byId.values()).sort((a, b) => b.date - a.date);
}

async function spotifyRecent(spotifyId, spotifyWebApi, spotifyRetry) {
  const since = Date.now() - RADAR_WINDOW_MS;
  const groups = [
    ["single", 10],
    ["album", 5],
    ["appears_on", 10],
  ];
  const recent = [];
  for (const [group, limit] of groups) {
    try {
      const res = await artistAlbums(spotifyWebApi, spotifyRetry, spotifyId, group, limit);
      (res.items || []).forEach((al) => {
        if (al.release_date_precision !== "day") return;
        if (dayMs(al.release_date) < since) return;
        if (isCompilationAppearance(al, spotifyId)) return;
        recent.push({ al, group });
      });
    } catch (e) {
      console.warn("DiscoSearch: radar lookup failed", e && e.message);
    }
  }
  if (!recent.length) return [];
  const full = await fullAlbums(
    spotifyWebApi,
    spotifyRetry,
    Array.from(new Set(recent.map((r) => r.al.id)))
  );
  const byId = new Map(full.map((al) => [al.id, al]));
  const out = [];
  recent.forEach(({ al, group }) => {
    const album = byId.get(al.id);
    const own = ((album && album.tracks && album.tracks.items) || []).filter((t) =>
      (t.artists || []).some((a) => a && a.id === spotifyId)
    );
    const lead = own[0];
    if (!lead) return;
    const title = group === "appears_on" ? lead.name : al.name;
    out.push({
      id: `sp:${al.id}`,
      src: "sp",
      title,
      type: trackType(title),
      group: group === "appears_on" ? "Appears on" : al.album_type === "album" ? "Album" : "Single",
      date: dayMs(al.release_date),
      image: pickImage(al.images, 640),
      thumb: pickImage(al.images, 64),
      trackId: lead.id,
      uri: lead.uri,
      artists: (lead.artists || []).map((a) => ({ id: a.id, name: a.name })),
      trackKeys: [versionKey(title), ...own.map((t) => versionKey(t.name))],
    });
  });
  const feats = await fetchAudioFeatures(spotifyWebApi, spotifyRetry, out.map((r) => r.trackId));
  const fById = new Map(feats.map((f) => [f.id, f]));
  return out.map((r) => {
    const f = fById.get(r.trackId);
    return f ? { ...r, key: f.key, mode: f.mode, tempo: f.tempo } : r;
  });
}

async function soundcloudRecent(scFetch, urn, names) {
  const since = Date.now() - RADAR_WINDOW_MS;
  const res = await scPaced(() =>
    scFetch(`/soundcloud/users/${encodeURIComponent(urn)}/tracks?limit=10`)
  );
  return listOf(res)
    .filter((t) => t && dayMs(t.created_at) >= since)
    .map((t) => {
      const title = stripArtistPrefix(t.title, names);
      return {
        id: `sc:${t.urn || t.id}`,
        src: "sc",
        title,
        type: trackType(title),
        group: "SoundCloud",
        date: dayMs(t.created_at),
        image: t.artwork_url ? t.artwork_url.replace("-large", "-t500x500") : null,
        thumb: t.artwork_url || null,
        urn: t.urn || `soundcloud:tracks:${t.id}`,
        isSet: !!isLikelySet(t.duration),
        sc: slimScTrack(t),
      };
    });
}

/**
 * Recent releases for your favorites, cached for six hours per artist. A
 * SoundCloud upload of a release that's also on Spotify shows once, as the
 * Spotify release, and a release by several favorites shows once for all.
 * @param {Array<{key, name, spotifyId, scUrns: string[]}>} favorites
 * @returns {Promise<Array>} newest first; each release lists its artistKeys
 */
export async function loadRadar({ favorites, spotifyWebApi, spotifyRetry, scFetch, force, cancelRef }) {
  const table = await openTable(RADAR_TABLE);
  const out = [];
  for (const fav of favorites) {
    if (cancelRef && cancelRef.current) break;
    let entry = force ? null : table.get(fav.key, RADAR_TTL);
    if (!entry) {
      const releases = [];
      if (fav.spotifyId) {
        releases.push(...(await spotifyRecent(fav.spotifyId, spotifyWebApi, spotifyRetry)));
      }
      if (scFetch) {
        const spotify = releases.slice();
        for (const urn of fav.scUrns || []) {
          try {
            releases.push(...dropScCopies(spotify, await soundcloudRecent(scFetch, urn, [fav.name])));
          } catch (e) {
            console.warn("DiscoSearch: SoundCloud radar lookup failed", e && e.message);
          }
        }
      }
      entry = { releases };
      table.set(fav.key, entry);
    }
    entry.releases.forEach((r) => out.push({ ...r, artistKey: fav.key }));
  }
  await table.flush();
  return mergeByRelease(out);
}

// --- search outside your library ---------------------------------------------

export async function searchArtistsElsewhere({ q, spotifyWebApi, spotifyRetry, scFetch, isKnown }) {
  const [sp, sc] = await Promise.all([
    spotifyRetry(() => spotifyWebApi.searchArtists(q, { limit: 8 }))
      .then((r) => (r && r.artists && r.artists.items) || [])
      .catch(() => []),
    scFetch
      ? scPaced(() => scFetch(`/soundcloud/search/users?q=${encodeURIComponent(q)}&limit=8`))
          .then(listOf)
          .catch(() => [])
      : Promise.resolve([]),
  ]);
  const out = [];
  sp.forEach((a) => {
    if (!a || !a.id || isKnown({ spotifyId: a.id })) return;
    out.push({
      src: "sp",
      key: `sp:${a.id}`,
      spotifyId: a.id,
      name: a.name,
      image: pickImage(a.images, 160),
      followers: a.followers ? a.followers.total : null,
      genres: a.genres || [],
    });
  });
  sc.forEach((u) => {
    if (!u || u.id == null || isKnown({ scUserId: String(u.id) })) return;
    const ref = scUserRef(u);
    out.push({
      src: "sc",
      key: `sc:${ref.id}`,
      scUser: ref,
      name: ref.username,
      image: ref.avatar,
      followers: ref.followers,
      uploads: u.track_count != null ? u.track_count : null,
    });
  });
  return out;
}
