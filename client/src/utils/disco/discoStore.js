import {
  getFirestore,
  collection,
  getDocs,
  doc,
  setDoc,
  writeBatch,
  query,
  where,
  serverTimestamp,
  Timestamp,
} from "firebase/firestore";
import { artistMirrorKey, mergeArtistMirror, readRecord, writeRecord } from "./discoCache";

// DiscoSearch's per-user artist records, stored under
// Users/{spotifyUserId}/discoArtists/{artistKey}, where the key is
// "sp:<spotifyArtistId>" or "sc:<soundcloudUserId>":
//   { name, favorite, favoritedAt, hidden, tags, genre,
//     sc: [{ id, urn, permalink, username, avatar, via, at }],
//     notOnSc, dismissed: [soundcloudUserId], lastOpenedAt, updatedAt }
// Writes merge, so each feature only touches its own fields, and every write
// stamps `updatedAt` so each device reads only what changed since its last
// load. Records are never deleted (clear their fields instead), or devices that
// already mirrored them would keep them. Same security caveat as crateMeta:
// relies on the Firestore project rules (the app uses Spotify OAuth, not
// Firebase Auth).

const artistDoc = (uid, key) => doc(getFirestore(), "Users", uid, "discoArtists", key);

export async function syncDiscoArtists(uid) {
  const key = artistMirrorKey(uid);
  const mirror = await readRecord(key, null).catch(() => null);
  const col = collection(getFirestore(), "Users", uid, "discoArtists");
  const since = mirror && mirror.since;
  const changed = since ? query(col, where("updatedAt", ">", new Timestamp(since.s, since.n))) : col;
  let snap;
  try {
    snap = await getDocs(changed);
  } catch (e) {
    if (!mirror) throw e;
    console.warn("DiscoSearch: using this device's saved artists", e && e.message);
    return new Map(Object.entries(mirror.artists || {}));
  }
  const next = mergeArtistMirror(
    mirror,
    snap.docs.map((d) => ({ id: d.id, data: d.data() }))
  );
  if (snap.size || !mirror) await writeRecord(key, next).catch(() => {});
  return new Map(Object.entries(next.artists));
}

export async function saveDiscoArtist(uid, key, partial) {
  await setDoc(artistDoc(uid, key), { ...partial, updatedAt: serverTimestamp() }, { merge: true });
}

// Firestore caps a batch at 500 writes.
const BATCH_MAX = 400;

export async function saveDiscoArtists(uid, entries) {
  for (let i = 0; i < entries.length; i += BATCH_MAX) {
    const batch = writeBatch(getFirestore());
    entries.slice(i, i + BATCH_MAX).forEach(([key, partial]) => {
      batch.set(artistDoc(uid, key), { ...partial, updatedAt: serverTimestamp() }, { merge: true });
    });
    await batch.commit();
  }
}
