// Set Search: run an import. The tracklist is deduplicated into one lookup per
// track; each result is copied to every play of that track. Progress is saved
// as it goes, Spotify's quota pauses the run, and a later run picks up only
// what's still pending.
import { identityOf } from "./parse";
import { matchEntry } from "./match";

export const MATCHED_STATES = ["matched", "confirmed"];

export function countsOf(entries) {
  const c = { tracks: entries.length, matched: 0, check: 0, notFound: 0, ids: 0, pending: 0 };
  entries.forEach((e) => {
    const s = e.match ? e.match.status : "pending";
    if (MATCHED_STATES.includes(s)) c.matched += 1;
    else if (s === "check") c.check += 1;
    else if (s === "notFound") c.notFound += 1;
    else if (s === "id") c.ids += 1;
    else c.pending += 1;
  });
  return c;
}

// Parsed entries as stored before matching: IDs are final, the rest pending.
export const initialEntries = (parsedEntries) =>
  parsedEntries.map((e) => ({ ...e, match: { status: e.flags.id ? "id" : "pending" } }));

const FEATURE_FIELDS = ["key", "mode", "tempo", "energy", "danceability", "valence"];
// The audio features a set crate keeps for a Spotify track.
export const slimFeatures = (f) => {
  const out = {};
  FEATURE_FIELDS.forEach((k) => {
    out[k] = f[k] != null ? f[k] : null;
  });
  return out;
};

async function attachFeatures(entries, fetchFeatures) {
  const ids = [
    ...new Set(
      entries
        .filter((e) => e.match && e.match.source === "spotify" && e.match.track && !e.match.track.features)
        .map((e) => e.match.track.id)
    ),
  ];
  if (!ids.length || !fetchFeatures) return entries;
  const byId = new Map((await fetchFeatures(ids)).filter(Boolean).map((f) => [f.id, slimFeatures(f)]));
  return entries.map((e) =>
    e.match && e.match.source === "spotify" && e.match.track && byId.has(e.match.track.id)
      ? { ...e, match: { ...e.match, track: { ...e.match.track, features: byId.get(e.match.track.id) } } }
      : e
  );
}

/**
 * Match every pending entry. `save({ entries, status })` persists progress;
 * `shouldStop()` ends the run early (as paused). Resolves to
 * { entries, status: "done" | "paused", quota, counts }.
 */
export async function runImport({ entries, searchSpotify, searchSoundcloud, fetchFeatures, save, shouldStop, onProgress, saveEvery = 8 }) {
  let work = entries.map((e) => (e.match ? e : { ...e, match: { status: e.flags.id ? "id" : "pending" } }));
  const groups = new Map();
  work.forEach((e, i) => {
    if (e.match.status !== "pending") return;
    const key = identityOf(e);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(i);
  });
  const total = groups.size;
  let done = 0;
  let sinceSave = 0;
  let stopped = false;
  let quota = false;
  for (const indexes of groups.values()) {
    if (shouldStop && shouldStop()) {
      stopped = true;
      break;
    }
    let match;
    try {
      match = await matchEntry(work[indexes[0]], { searchSpotify, searchSoundcloud });
    } catch (e) {
      if (e && e.quota) {
        quota = true;
        break;
      }
      // Left pending: the next run retries it.
      continue;
    }
    work = work.map((e, i) => (indexes.includes(i) ? { ...e, match } : e));
    done += 1;
    sinceSave += 1;
    if (onProgress) onProgress({ done, total, entries: work });
    if (sinceSave >= saveEvery) {
      sinceSave = 0;
      await save({ entries: work, status: "matching" });
    }
  }
  if (!quota) work = await attachFeatures(work, fetchFeatures);
  const counts = countsOf(work);
  const status = stopped || quota || counts.pending ? "paused" : "done";
  await save({ entries: work, status });
  return { entries: work, status, quota, counts };
}
