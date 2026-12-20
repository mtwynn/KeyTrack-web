// Set Search: read a DJ set's tracklist (a YouTube comment or description, or
// any pasted text) into moments, one per timestamp, and the tracks played at
// each moment, where "w/" layers one track over another. Pure, no I/O.
import { normName, titleKey, trackType } from "../disco/names";

const KEEP_LINK_HOSTS = /(^|\.)(1001\.tl|1001tracklists\.com|soundcloud\.com|on\.soundcloud\.com|open\.spotify\.com)$/i;

// Markdown links ("[0:00](https://…)") keep their label. Reference links
// (1001.tl, SoundCloud, Spotify) are collected; other URLs are dropped.
export function normalizeText(raw) {
  const links = [];
  const keep = (u) => {
    try {
      if (KEEP_LINK_HOSTS.test(new URL(u).hostname)) links.push(u);
    } catch (e) {
      // not a URL
    }
  };
  let text = String(raw || "").replace(/\[([^\]]*)\]\(([^)]*)\)/g, (m, label) => {
    const l = label.trim();
    if (/^https?:\/\//i.test(l)) {
      keep(l);
      return " ";
    }
    return l;
  });
  text = text.replace(/https?:\/\/[^\s)\]]+/g, (u) => {
    keep(u);
    return " ";
  });
  return { text, links: [...new Set(links)] };
}

// m:ss or h:mm:ss that isn't part of a longer run of digits and colons. No
// lookbehind: older Safari can't parse it.
const TS = /(^|[^\d:])(\d{1,2}(?::\d{2}){1,2})(?![\d:])/g;

// "[00:00]" or "(00:00)": a time in brackets reads as the time alone, so its
// brackets don't end up on the tracks either side of it.
const BRACKETED_TS = /\[\s*(\d{1,2}(?::\d{2}){1,2})\s*\]|\(\s*(\d{1,2}(?::\d{2}){1,2})\s*\)/g;

export const toSeconds = (ts) => ts.split(":").reduce((acc, n) => acc * 60 + parseInt(n, 10), 0);

const validStamp = (ts) => ts.split(":").slice(1).every((p) => parseInt(p, 10) < 60);

function findStamps(body) {
  const out = [];
  TS.lastIndex = 0;
  let m;
  while ((m = TS.exec(body))) {
    if (!validStamp(m[2])) continue;
    const index = m.index + m[1].length;
    out.push({ ts: m[2], index, end: index + m[2].length });
  }
  return out;
}

const VERSION_WORDS = /\b(remix|rmx|edit|flip|refix|bootleg|vip|mix|rework|remake|mashup|version)\b/i;
const NOTE_HINT = /\b(on stage|live|guitar|vocals|proposal|surprise|guest|b2b)\b/i;

const SEPARATOR = /^[-–—|:]+$/;
const capsWord = (w) => w === w.toUpperCase() && !/[()]/.test(w) && !SEPARATOR.test(w);

// "[DABIN LIVE GUITAR]" or "[FROSTTOP ON STAGE]" describe the moment, not a track.
function extractNotes(s) {
  const notes = [];
  let text = s.replace(/\[([^\]]+)\]/g, (m, inner) => {
    const upper = inner === inner.toUpperCase() && /[A-Z]/.test(inner);
    if (upper && NOTE_HINT.test(inner) && !VERSION_WORDS.test(inner)) {
      notes.push(inner.trim());
      return " ";
    }
    return m;
  });
  // The same note without brackets, ending the moment: "… (ID Remix) SULLIVAN
  // KING ON STAGE". Only after a ")" or a word with small letters, so an
  // all-capitals title ("- RUN IT BACK") is never read as a note.
  const words = text.trim().split(/\s+/);
  let i = words.length;
  while (i > 0 && capsWord(words[i - 1])) i -= 1;
  const run = words.slice(i).join(" ");
  if (i > 0 && !SEPARATOR.test(words[i - 1]) && words.length - i >= 2 && NOTE_HINT.test(run) && !VERSION_WORDS.test(run)) {
    notes.push(run);
    text = words.slice(0, i).join(" ");
  }
  return { text, notes };
}

const splitArtists = (s) =>
  String(s || "")
    .split(/\s+(?:&|x|×|vs\.?)\s+|\s*,\s*/i)
    .map((t) => t.trim())
    .filter(Boolean);

// The DJ's own edits for the show. The studio version is what gets matched.
const DJ_ONLY = /\b(live edit|live version|intro mix|intro edit|outro|tour edit|finale edit)\b|\b[ivx]+ edit\b|\b(19|20)\d{2} (vip )?edit\b/i;
const GENERIC_EDITOR = /^(radio|extended|original|club|live|vip|instrumental|acoustic|id)$/i;

// One "(…)" part of a title: a version (remixer + type), a DJ-only edit, an
// ID or unreleased flag, or title text such as "(U & I)".
function classifyPart(p) {
  const s = p.trim();
  if (/^unreleased$/i.test(s)) return { kind: "unreleased" };
  if (/^id (remix|edit|flip|vip|bootleg|mashup)$/i.test(s)) return { kind: "idVersion", type: trackType(`x (${s})`) };
  if (DJ_ONLY.test(s)) return { kind: "djOnly", text: s };
  const versions = s
    .split(/\s+\/\s+/)
    .map((l) => {
      const m = /^(.*?)\s*\b(vip remix|remix|rmx|vip|flip|edit|bootleg|rework|refix|mashup|remake)$/i.exec(l.trim());
      if (!m) return null;
      const by = m[1].trim();
      return { type: trackType(`x (${l})`), remixer: by && !GENERIC_EDITOR.test(by) ? by : null, text: l.trim() };
    })
    .filter(Boolean);
  if (versions.length) return { kind: "version", versions };
  return { kind: "extra", text: s };
}

function parseEntry(raw, prev) {
  const str = raw.trim().replace(/^[-–—|:]\s*/, "");
  if (/^id(\s*[-–—]\s*id)?$/i.test(str)) return { raw: str, id: true };
  const m = /^(.*?)\s+[-–—]\s+(.*)$/.exec(str);
  // "Crankdat - ID": their track that nobody has named yet.
  if (m && /^id$/i.test(m[2].trim())) {
    const [by, ft] = m[1].split(/\s+(?:ft\.?|feat\.?|featuring)\s+/i);
    return { raw: str, id: true, artists: splitArtists(by), featured: splitArtists(ft) };
  }
  const artistPart = m ? m[1] : prev ? prev.artistPart : "";
  // "(MY BAD & SOUL VALIENT) Remix": a trailing type word belongs to the last part.
  const listed = (m ? m[2] : str).trim();
  const titlePart = listed.replace(/\(([^)]*)\)\s+(remix|edit|flip|vip|bootleg)$/i, "($1 $2)");
  const [primary, featured] = artistPart.split(/\s+(?:ft\.?|feat\.?|featuring)\s+/i);
  const parts = [];
  const base = titlePart
    .replace(/\s*\(([^)]*)\)/g, (mm, inner) => {
      parts.push(inner);
      return "";
    })
    .trim();
  const classified = parts.map(classifyPart);
  const versions = classified.filter((c) => c.kind === "version").flatMap((c) => c.versions);
  const played = versions[versions.length - 1] || null;
  const extras = classified.filter((c) => c.kind === "extra").map((c) => c.text);
  const idVersion = classified.find((c) => c.kind === "idVersion");
  return {
    raw: str,
    listed,
    artistPart,
    artists: splitArtists(primary),
    featured: splitArtists(featured),
    inferredArtist: !m && !!prev,
    base,
    extras,
    title: extras.length ? `${base} (${extras.join(") (")})` : base,
    type: idVersion ? idVersion.type : played ? played.type : "Original",
    remixer: played ? played.remixer : null,
    baseVersion: versions.length > 1 ? { type: versions[0].type, remixer: versions[0].remixer } : null,
    idVersion: !!idVersion,
    unreleased: classified.some((c) => c.kind === "unreleased"),
    djOnly: classified.filter((c) => c.kind === "djOnly").map((c) => c.text),
  };
}

// The same track, wherever it's played: sorted artists, title with its
// non-version extras (so "Alive (Acoustic)" isn't "Alive"), remixer and type.
// Unidentified ("ID") tracks have no identity: each is its own unknown.
export function identityOf(e) {
  if (e.flags.id) return null;
  const artists = e.artists.map(normName).sort().join(" ");
  return `${artists}|${titleKey([e.base, ...e.extras].join(" "))}|${normName(e.remixer || "")}|${e.type}`;
}

/**
 * Parse a tracklist into { moments, entries, links, timed, monotonic }.
 * moments: [{ t, ts, notes }] (t in seconds, null without timestamps).
 * entries: one per track in play order, each with its moment index and layer
 * ("a" is the moment's lead, "b"… are "w/" layers). `title` is the song
 * without its version (that's in type/remixer); `listed` is the title as the
 * tracklist wrote it.
 */
export function parseTracklist(rawText) {
  const { text, links } = normalizeText(rawText);
  const body = text.replace(/^\s*(tracklist|setlist|track list)\s*:?/i, " ").replace(BRACKETED_TS, (m, a, b) => ` ${a || b} `);
  const stamps = findStamps(body);
  const segments = [];
  if (stamps.length >= 2) {
    stamps.forEach((s, i) => {
      const end = i + 1 < stamps.length ? stamps[i + 1].index : body.length;
      segments.push({ ts: s.ts, t: toSeconds(s.ts), body: body.slice(s.end, end) });
    });
  } else {
    // No timestamps: one line per moment; a line starting with "w/" joins the one above.
    body
      .split(/\r?\n/)
      .map((l) => l.replace(/^\s*(#?\d{1,3}[.)]?|\d{1,3}\s)\s*/, "").trim())
      .filter(Boolean)
      .forEach((l) => {
        if (/^w\/\s+/i.test(l) && segments.length) segments[segments.length - 1].body += " " + l;
        else segments.push({ ts: null, t: null, body: l });
      });
  }
  const moments = [];
  const entries = [];
  segments.forEach((seg) => {
    const { text: cleaned, notes } = extractNotes(seg.body);
    const parsed = [];
    let prev = null;
    cleaned
      .split(/\s+w\/\s+/i)
      .map((c) => c.trim())
      .filter(Boolean)
      .forEach((c) => {
        const e = parseEntry(c, prev);
        if (!e.id) prev = e;
        parsed.push(e);
      });
    if (!parsed.length) return;
    const moment = moments.length;
    moments.push({ t: seg.t, ts: seg.ts, notes });
    parsed.forEach((e, li) => {
      const entry = e.id
        ? { order: entries.length + 1, moment, layer: String.fromCharCode(97 + li), raw: e.raw, listed: "ID", artists: e.artists || [], featured: e.featured || [], base: "ID", extras: [], title: "ID", type: "Original", remixer: null, baseVersion: null, flags: { id: true, idVersion: false, unreleased: false, djOnly: [], inferredArtist: false } }
        : {
            order: entries.length + 1,
            moment,
            layer: String.fromCharCode(97 + li),
            raw: e.raw,
            listed: e.listed,
            artists: e.artists,
            featured: e.featured,
            base: e.base,
            extras: e.extras,
            title: e.title,
            type: e.type,
            remixer: e.remixer,
            baseVersion: e.baseVersion,
            flags: { id: false, idVersion: e.idVersion, unreleased: e.unreleased, djOnly: e.djOnly, inferredArtist: e.inferredArtist },
          };
      entries.push(entry);
    });
  });
  const timed = moments.length > 0 && moments.every((m) => m.t != null);
  const monotonic = timed && moments.every((m, i) => i === 0 || m.t > moments[i - 1].t);
  return { moments, entries, links, timed, monotonic };
}
