// Set Search: fix a set crate's match by hand. Keep a Check, pick one of its
// runner-ups, or paste the right track's Spotify or SoundCloud link. A fix is
// confirmed and goes to every play of that track in the set.
import { identityOf } from "./parse";
import { spotifySnapshot, soundcloudSnapshot } from "./match";

const SPOTIFY_ID = /^[A-Za-z0-9]{22}$/;
const SOUNDCLOUD_HOSTS = new Set(["soundcloud.com", "www.soundcloud.com", "m.soundcloud.com"]);
// Second path parts that are a page of the artist's, not a track.
const NOT_A_TRACK = new Set(["sets", "likes", "reposts", "tracks", "albums", "popular-tracks", "followers", "following", "comments", "spotlight"]);

/**
 * A pasted Spotify or SoundCloud track link: { source: "spotify", id } or
 * { source: "soundcloud", url }. Null for anything else, playlists and
 * albums included.
 */
export function trackLink(text) {
  const s = String(text || "").trim();
  const uri = /^spotify:track:(.+)$/.exec(s);
  if (uri) return SPOTIFY_ID.test(uri[1]) ? { source: "spotify", id: uri[1] } : null;
  let u;
  try {
    u = new URL(s);
  } catch (e) {
    return null;
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  const host = u.hostname.toLowerCase();
  const parts = u.pathname.split("/").filter(Boolean);
  if (host === "open.spotify.com") {
    const p = /^intl-/i.test(parts[0] || "") ? parts.slice(1) : parts;
    return p.length === 2 && p[0] === "track" && SPOTIFY_ID.test(p[1]) ? { source: "spotify", id: p[1] } : null;
  }
  // Share links from the SoundCloud app.
  if (host === "on.soundcloud.com") return parts.length === 1 ? { source: "soundcloud", url: `https://on.soundcloud.com/${parts[0]}` } : null;
  if (!SOUNDCLOUD_HOSTS.has(host) || NOT_A_TRACK.has(parts[1])) return null;
  // artist/track, or artist/track/s-… for a private track.
  if (parts.length === 2 || (parts.length === 3 && /^s-[A-Za-z0-9]+$/.test(parts[2]))) {
    return { source: "soundcloud", url: `https://soundcloud.com/${parts.join("/")}` };
  }
  return null;
}

/**
 * The track a link points at, as a set crate stores it: { source, track }, or
 * null when the link isn't a track. Lookups are passed in.
 */
export async function resolveTrackLink(link, { getSpotifyTrack, resolveSoundcloud }) {
  if (link.source === "spotify") {
    const t = await getSpotifyTrack(link.id);
    return t && t.id ? { source: "spotify", track: spotifySnapshot(t) } : null;
  }
  const t = await resolveSoundcloud(link.url);
  return t && t.kind === "track" ? { source: "soundcloud", track: soundcloudSnapshot(t) } : null;
}

/** The match a fix stores: the track you picked or kept, confirmed. */
export const fixedMatch = ({ source, track, score }) => ({ status: "confirmed", source, track, ...(score != null ? { score } : {}), manual: true });

/** The match left when you remove a wrong one. */
export const removedMatch = () => ({ status: "notFound", manual: true });

/**
 * `entries` with `match` on the entry numbered `order` and on every other play
 * of the same track. Each ID is its own unknown, so naming one names only it.
 */
export function applyFix(entries, order, match) {
  const target = entries.find((e) => e.order === order);
  if (!target) return entries;
  const key = identityOf(target);
  return entries.map((e) => (e.order === order || (key !== null && identityOf(e) === key) ? { ...e, match } : e));
}
