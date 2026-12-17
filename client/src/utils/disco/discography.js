// Discography assembly for DiscoSearch crates. Pure functions over API
// responses; fetching lives in discoData.js.

import { isLikelySet } from "../soundcloudCrates";
import { containsName, isChannelUpload, normName, stripArtistPrefix, titleKey, trackType } from "./names";

export const VARIOUS_ARTISTS_ID = "0LyfQWJT6nXafLPZqxe9Of";

export function isVariousArtists(artists) {
  return (artists || []).some(
    (a) => a && (a.id === VARIOUS_ARTISTS_ID || normName(a.name) === "various artists")
  );
}

// Someone else's compilation the artist merely appears on.
export function isCompilationAppearance(album, spotifyId) {
  if (!album) return true;
  if (isVariousArtists(album.artists)) return true;
  const own = (album.artists || []).some((a) => a && a.id === spotifyId);
  return album.album_type === "compilation" && !own;
}

const TYPE_RANK = { single: 0, album: 1, compilation: 2 };
// Release dates are calendar days in your own time zone ("2025" -> Jan 1).
const releaseMs = (album) => {
  const m = /^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?$/.exec((album && album.release_date) || "");
  return m ? new Date(+m[1], m[2] ? +m[2] - 1 : 0, m[3] ? +m[3] : 1).getTime() : 0;
};

const slimAlbum = (al) => ({
  id: al.id,
  name: al.name,
  album_type: al.album_type,
  artists: (al.artists || []).map((a) => ({ id: a.id, name: a.name })),
  images: al.images || [],
  release_date: al.release_date,
  release_date_precision: al.release_date_precision,
  uri: al.uri,
});

/**
 * Turn full album objects into playlist-item shaped tracks credited to the
 * artist, skipping other people's compilations and collapsing tracks with the
 * same title to their earliest release. Newest first.
 */
export function selectDiscographyTracks(spotifyId, albums) {
  const candidates = [];
  (albums || []).forEach((album) => {
    if (isCompilationAppearance(album, spotifyId)) return;
    const slim = slimAlbum(album);
    const tracks = (album.tracks && album.tracks.items) || [];
    tracks.forEach((t) => {
      if (!t || !t.id) return;
      if (!(t.artists || []).some((a) => a && a.id === spotifyId)) return;
      candidates.push({ added_at: null, track: { ...t, album: slim } });
    });
  });
  candidates.sort(
    (a, b) =>
      releaseMs(a.track.album) - releaseMs(b.track.album) ||
      (TYPE_RANK[a.track.album.album_type] || 0) - (TYPE_RANK[b.track.album.album_type] || 0)
  );
  const seen = new Set();
  const out = [];
  candidates.forEach((item) => {
    const k = titleKey(item.track.name);
    if (!k || seen.has(k)) return;
    seen.add(k);
    out.push(item);
  });
  return out.sort((a, b) => releaseMs(b.track.album) - releaseMs(a.track.album));
}

export const scTitleFor = (t, names) => stripArtistPrefix(t && t.title, names);

/**
 * The artist's own SoundCloud uploads, minus DJ sets when sets are disabled,
 * minus uploads that credit only someone else (a label account's other
 * artists, a friend's premiere), and minus uploads that duplicate a Spotify
 * release (same title, same version).
 */
export function filterScUploads(scTracks, spotifyItems, names, { hideSets = false } = {}) {
  const spotifyKeys = new Set();
  (spotifyItems || []).forEach((it) => {
    const name = it && it.track && it.track.name;
    if (name) spotifyKeys.add(`${titleKey(name)}|${trackType(name)}`);
  });
  const seen = new Set();
  return (scTracks || []).filter((t) => {
    if (!t) return false;
    const urn = t.urn || String(t.id);
    if (seen.has(urn)) return false;
    seen.add(urn);
    if (hideSets && isLikelySet(t.duration)) return false;
    if (isChannelUpload(t, names)) return false;
    const title = scTitleFor(t, names);
    return !spotifyKeys.has(`${titleKey(title)}|${trackType(title)}`);
  });
}

const OTHER_TYPES = new Set(["Remix", "Flip", "Bootleg", "Edit", "Mashup", "VIP"]);

// Other people's remixes, flips, bootlegs and edits of the artist, from a
// SoundCloud track search for their name.
export function editsByOthers(tracks, artistName, ownUserIds, { limit = 40 } = {}) {
  const own = new Set((ownUserIds || []).map(String));
  const seen = new Set();
  const out = [];
  (tracks || []).forEach((t) => {
    if (!t || !t.user || own.has(String(t.user.id))) return;
    const urn = t.urn || String(t.id);
    if (seen.has(urn) || isLikelySet(t.duration)) return;
    if (!containsName(t.title, artistName)) return;
    if (!OTHER_TYPES.has(trackType(t.title))) return;
    seen.add(urn);
    out.push(t);
  });
  return out.slice(0, limit);
}

// Release time of any crate item (Spotify album date or SoundCloud date).
export function itemReleaseMs(item) {
  if (!item) return 0;
  if (item.__scRaw) {
    const raw = item.__scRaw;
    const s = String(raw.display_date || raw.release_date || raw.created_at || "");
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (m) return new Date(+m[1], +m[2] - 1, +m[3]).getTime();
    const t = Date.parse(s);
    return Number.isFinite(t) ? t : 0;
  }
  return releaseMs(item.track && item.track.album);
}
