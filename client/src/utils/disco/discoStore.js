import { getFirestore, collection, getDocs, doc, setDoc, writeBatch } from "firebase/firestore";

// DiscoSearch's per-user artist records, stored under
// Users/{spotifyUserId}/discoArtists/{artistKey}, where the key is
// "sp:<spotifyArtistId>" or "sc:<soundcloudUserId>":
//   { name, favorite, favoritedAt, hidden, tags, genre,
//     sc: [{ id, urn, permalink, username, avatar, via, at }],
//     notOnSc, dismissed: [soundcloudUserId], lastOpenedAt }
// Writes merge, so each feature only touches its own fields. Same security
// caveat as crateMeta: relies on the Firestore project rules (the app uses
// Spotify OAuth, not Firebase Auth).

const artistDoc = (uid, key) => doc(getFirestore(), "Users", uid, "discoArtists", key);

export async function fetchDiscoArtists(uid) {
  const snap = await getDocs(collection(getFirestore(), "Users", uid, "discoArtists"));
  const out = new Map();
  snap.docs.forEach((d) => out.set(d.id, d.data()));
  return out;
}

export async function saveDiscoArtist(uid, key, partial) {
  await setDoc(artistDoc(uid, key), partial, { merge: true });
}

// Firestore caps a batch at 500 writes.
const BATCH_MAX = 400;

export async function saveDiscoArtists(uid, entries) {
  for (let i = 0; i < entries.length; i += BATCH_MAX) {
    const batch = writeBatch(getFirestore());
    entries.slice(i, i + BATCH_MAX).forEach(([key, partial]) => {
      batch.set(artistDoc(uid, key), partial, { merge: true });
    });
    await batch.commit();
  }
}
