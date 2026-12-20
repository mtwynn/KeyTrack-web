// Set Search: turn a set crate's stored entries into what the shared crate
// view (CombinedPlaylist → Playlist) renders, one row per play, in set order.
import KeyMap from "../KeyMap";
import { compatibleCamelot } from "../harmonic";
import { identityOf } from "./parse";
import { MATCHED_STATES } from "./importer";

export const PLACEHOLDER_PREFIX = "setentry:";

export function tagsOf(e) {
  const s = e.match ? e.match.status : "pending";
  const tags = [];
  if (e.flags.id) tags.push("ID");
  if (e.flags.idVersion) tags.push("ID remix");
  if (e.flags.unreleased) tags.push("Unreleased");
  if (e.flags.djOnly && e.flags.djOnly.length) tags.push("Live edit");
  if (s === "check") tags.push("Check");
  if (s === "notFound") tags.push("Not found");
  if (s === "pending") tags.push("Matching");
  return tags;
}

const playable = (e) => e.match && e.match.track && (MATCHED_STATES.includes(e.match.status) || e.match.status === "check");

// A matched track's id as the crate lists it (SoundCloud rows go by URN).
const rowTrackId = (match) => (match.source === "soundcloud" ? match.track.urn || String(match.track.id) : match.track.id);

// Row details each crate row carries for the set view.
function rowMeta(e, moments, leadOf, lastOfMoment, leadIds, first) {
  const lead = leadOf[e.moment];
  const m = moments[e.moment] || {};
  return {
    __order: e.order,
    __rowKey: `e${e.order}`,
    __set: {
      order: e.order,
      moment: e.moment,
      layer: e.layer,
      lead: e.layer === "a",
      ts: m.ts || null,
      t: m.t != null ? m.t : null,
      listed: e.listed || e.title,
      status: e.match ? e.match.status : "pending",
      first,
      tags: tagsOf(e),
      leadOrder: lead ? lead.order : e.order,
      leadTitle: lead ? lead.listed || lead.title : "",
      notes: lastOfMoment[e.moment] === e.order ? m.notes || [] : [],
      prevLeadId: e.layer === "a" ? leadIds[e.moment - 1] || null : null,
      nextLeadId: e.layer === "a" ? leadIds[e.moment + 1] || null : null,
    },
  };
}

const spotifyItem = (track, meta) => ({
  ...meta,
  track: {
    id: track.id,
    uri: track.uri,
    name: track.name,
    artists: (track.artists || []).map((a) => ({ id: a.id || undefined, name: a.name })),
    album: { images: track.image ? [{ url: track.image }] : [], release_date: track.releaseDate || undefined, release_date_precision: track.releaseDatePrecision || undefined },
    duration_ms: track.durationMs || null,
    external_urls: {},
  },
});

const placeholderItem = (e, meta) => ({
  ...meta,
  __source: "none",
  track: { id: `${PLACEHOLDER_PREFIX}${e.order}`, uri: null, name: e.listed || e.title, artists: e.artists.map((name) => ({ name })), album: { images: [] }, external_urls: {} },
});

/** Inputs for CombinedPlaylist: every play in the set, one row each. */
export function crateInputs(entries, moments) {
  const leadOf = {};
  const lastOfMoment = {};
  entries.forEach((e) => {
    if (e.layer === "a") leadOf[e.moment] = e;
    lastOfMoment[e.moment] = e.order;
  });
  // Each moment's playable lead, for key changes between neighbors.
  const leadIds = {};
  moments.forEach((m, i) => {
    const lead = leadOf[i];
    leadIds[i] = lead && playable(lead) ? rowTrackId(lead.match) : null;
  });
  const seen = new Set();
  const spotifyItems = [];
  const scTracks = [];
  const extraItems = [];
  const features = new Map();
  entries.forEach((e) => {
    const id = identityOf(e);
    const first = id === null || !seen.has(id);
    if (id !== null) seen.add(id);
    const meta = rowMeta(e, moments, leadOf, lastOfMoment, leadIds, first);
    if (!playable(e)) return extraItems.push(placeholderItem(e, meta));
    const t = e.match.track;
    if (e.match.source === "soundcloud") return scTracks.push({ ...t, ...meta });
    spotifyItems.push(spotifyItem(t, meta));
    if (t.features && !features.has(t.id)) features.set(t.id, { id: t.id, ...t.features });
  });
  return { spotifyItems, spotifyFeatures: [...features.values()], scTracks, extraItems };
}

/**
 * The set's own filters as a row predicate for the crate view, or null when
 * none is on: unique (first play of each track), check, notFound.
 */
export function setFilterOf({ unique, check, notFound } = {}) {
  if (!unique && !check && !notFound) return null;
  return (item) => {
    const s = item.__set;
    if (!s) return false;
    if (unique && !s.first) return false;
    if (check || notFound) return (check && s.status === "check") || (notFound && s.status === "notFound");
    return true;
  };
}

/**
 * While a filter hides a moment's lead, its matching "w/" rows still show the
 * lead above them, dimmed, so they read in context. `allItems` are the crate's
 * rows as the crate view built them.
 */
export function withContext(items, allItems) {
  const leads = new Map();
  (allItems || []).forEach((it) => it.__set && it.__set.lead && leads.set(it.__set.leadOrder, it));
  const present = new Set(items.map((it) => it.__order));
  const added = new Set();
  const extra = [];
  items.forEach((it) => {
    const s = it.__set;
    if (!s || s.lead || present.has(s.leadOrder) || added.has(s.leadOrder)) return;
    const lead = leads.get(s.leadOrder);
    if (!lead) return;
    added.add(s.leadOrder);
    extra.push({ ...lead, __rowKey: `c${s.leadOrder}`, __context: true });
  });
  return extra.length ? [...items, ...extra] : items;
}

export const camelotOf = (k) => (k && KeyMap[k.key] ? KeyMap[k.key].camelot[k.mode] : null);

// The key move between two moments, by KeyTrack's harmonic rules.
export function keyChange(from, to) {
  if (!from || !to) return null;
  if (from === to) return { label: "Same key", ok: true };
  const n = (c) => parseInt(c, 10);
  if (n(from) === n(to)) return { label: "Relative", ok: true };
  if (compatibleCamelot(from).has(to)) return { label: (n(to) - n(from) + 12) % 12 === 1 ? "+1" : "\u22121", ok: true };
  return { label: "Key jump", ok: false };
}
