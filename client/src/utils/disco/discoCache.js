// On-device DiscoSearch cache (IndexedDB "disco" store). Small lookup tables
// live in one record each so a page load is a handful of reads, and each
// discography gets its own record so opening a crate reads only that artist.

import { DISCO_STORE, idbDelete, idbGet, idbSet } from "../crateStore";

export const DAY = 24 * 60 * 60 * 1000;
// How far back the new-release radar looks.
export const RADAR_WINDOW_MS = 30 * DAY;

export async function readRecord(key, fallback = {}) {
  const rec = await idbGet(key, DISCO_STORE);
  return rec == null ? fallback : rec;
}

export function writeRecord(key, value) {
  return idbSet(key, value, DISCO_STORE);
}

// A table of { [id]: { ...value, at } } entries with a time-to-live.
export async function openTable(key) {
  const data = await readRecord(key, {});
  let dirty = false;
  return {
    get(id, ttlMs) {
      const e = data[id];
      if (!e) return null;
      if (ttlMs && Date.now() - (e.at || 0) > ttlMs) return null;
      return e;
    },
    set(id, value) {
      data[id] = { ...value, at: Date.now() };
      dirty = true;
    },
    all: () => data,
    async flush() {
      if (!dirty) return;
      dirty = false;
      await writeRecord(key, data);
    },
  };
}

// Saved artists (Firestore Users/{uid}/discoArtists), mirrored on this device so
// a page load reads only the records changed since the last one. `since` is the
// newest server `updatedAt` seen, as { s, n } (seconds, nanoseconds).
export const artistMirrorKey = (uid) => `artists:${uid}`;

const stampOf = (ts) =>
  ts && typeof ts.seconds === "number" ? { s: ts.seconds, n: ts.nanoseconds || 0 } : null;
const isLater = (a, b) => !b || a.s > b.s || (a.s === b.s && a.n > b.n);

// Folds fetched docs ([{ id, data }]) into a mirror; each doc replaces its entry.
export function mergeArtistMirror(mirror, docs) {
  const artists = { ...((mirror && mirror.artists) || {}) };
  let since = (mirror && mirror.since) || null;
  docs.forEach(({ id, data }) => {
    const { updatedAt, ...record } = data || {};
    artists[id] = record;
    const stamp = stampOf(updatedAt);
    if (stamp && isLater(stamp, since)) since = stamp;
  });
  return { artists, since };
}

// Discographies: one record per artist key, pruned to the most recently opened.
const DISC_MAX = 80;
const discKey = (artistKey) => `disc:${artistKey}`;

export const readDiscography = (artistKey) => readRecord(discKey(artistKey), null);

export async function writeDiscography(artistKey, value) {
  await writeRecord(discKey(artistKey), { ...value, at: Date.now() });
  const lru = await readRecord("disc-lru", {});
  lru[artistKey] = Date.now();
  const keys = Object.keys(lru).sort((a, b) => lru[b] - lru[a]);
  const drop = keys.slice(DISC_MAX);
  drop.forEach((k) => delete lru[k]);
  await writeRecord("disc-lru", lru);
  if (drop.length) await idbDelete(drop.map(discKey), DISCO_STORE);
}
