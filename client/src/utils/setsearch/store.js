import { getFirestore, collection, doc, getDocs, getDoc, writeBatch } from "firebase/firestore";
import { countsOf } from "./importer";

// Set crates live in Firestore under Users/{uid}/setCrates/{setId}: a small
// summary for the Set Search grid, plus data/entries (the tracklist and its
// matches) that loads only when the crate opens. Set Builder's saved sets are
// Users/{uid}/sets, a different collection. Like sets.js and discoStore.js,
// access relies on the project's Firestore rules (sign-in is Spotify OAuth).

export const SCHEMA = 1;
// Firestore's per-document limit is 1 MiB; stay well under it.
const MAX_DOC_BYTES = 900 * 1000;

const db = () => getFirestore();
const setsRef = (uid) => collection(db(), "Users", uid, "setCrates");
const summaryRef = (uid, id) => doc(db(), "Users", uid, "setCrates", id);
const dataRef = (uid, id) => doc(db(), "Users", uid, "setCrates", id, "data", "entries");

// Firestore rejects undefined values; a JSON round trip drops them.
export const clean = (v) => JSON.parse(JSON.stringify(v));

const bytes = (v) => new Blob([JSON.stringify(v)]).size;

// The entries document, trimmed to fit: alternatives go first, then the raw
// tracklist text is shortened.
export function fitData(data) {
  let out = clean(data);
  if (bytes(out) <= MAX_DOC_BYTES) return out;
  out = { ...out, entries: out.entries.map((e) => (e.match && e.match.alts ? { ...e, match: { ...e.match, alts: [] } } : e)) };
  if (bytes(out) <= MAX_DOC_BYTES) return out;
  return { ...out, raw: String(out.raw || "").slice(0, 100 * 1000) };
}

export const summaryOf = ({ title, source, moments, entries, status, createdAt }) => ({
  v: SCHEMA,
  title,
  createdAt,
  updatedAt: Date.now(),
  source,
  status,
  counts: { ...countsOf(entries), moments: moments.length },
});

export async function listSetCrates(uid) {
  const snap = await getDocs(setsRef(uid));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}

/** Create a set crate from a parsed tracklist. Resolves to { id, summary }. */
export async function createSetCrate(uid, { title, source, raw, moments, entries }) {
  const ref = doc(setsRef(uid));
  const summary = summaryOf({ title, source, moments, entries, status: "matching", createdAt: Date.now() });
  const batch = writeBatch(db());
  batch.set(ref, clean(summary));
  batch.set(dataRef(uid, ref.id), fitData({ v: SCHEMA, raw, moments, entries }));
  await batch.commit();
  return { id: ref.id, summary };
}

/**
 * Save matching progress: the entries plus the summary's counts and status.
 * Without a status (a fix by hand), the summary keeps the one it has.
 */
export async function saveSetProgress(uid, id, { moments, entries, status }) {
  const batch = writeBatch(db());
  batch.set(summaryRef(uid, id), clean({ updatedAt: Date.now(), status, counts: { ...countsOf(entries), moments: moments.length } }), { merge: true });
  batch.set(dataRef(uid, id), fitData({ v: SCHEMA, moments, entries }), { merge: true });
  await batch.commit();
}

export async function loadSetData(uid, id) {
  const snap = await getDoc(dataRef(uid, id));
  return snap.exists() ? snap.data() : null;
}

export async function renameSetCrate(uid, id, title) {
  const batch = writeBatch(db());
  batch.set(summaryRef(uid, id), { title, updatedAt: Date.now() }, { merge: true });
  await batch.commit();
}

export async function deleteSetCrate(uid, id) {
  const batch = writeBatch(db());
  batch.delete(dataRef(uid, id));
  batch.delete(summaryRef(uid, id));
  await batch.commit();
}
