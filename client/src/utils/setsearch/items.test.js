import fs from "fs";
import path from "path";
import { parseTracklist } from "./parse";
import { initialEntries } from "./importer";
import { crateInputs, setFilterOf, withContext, keyChange, PLACEHOLDER_PREFIX } from "./items";

const RAW = fs.readFileSync(path.join(__dirname, "__fixtures__", "dabin-redrocks-2026.txt"), "utf8");
const parsed = parseTracklist(RAW);

// Match Summer's Gone on Spotify and one remix on SoundCloud; the rest stays
// unmatched, except one flagged for a check.
const entries = initialEntries(parsed.entries).map((e) => {
  if (e.title === "Summer's Gone" && e.type === "Original") return { ...e, match: { status: "matched", source: "spotify", track: { id: "sg", uri: "spotify:track:sg", name: "Summer's Gone", artists: [{ name: "Dabin" }], features: { key: 1, mode: 1, tempo: 140 } } } };
  if (e.remixer === "TELYKAST") return { ...e, match: { status: "matched", source: "soundcloud", track: { urn: "soundcloud:tracks:5", id: 5, title: "Medicine (TELYKAST Remix)", user: { username: "TELYKAST" } } } };
  if (e.title === "Lights" && e.layer === "a" && e.artists.includes("SYNYMATA")) return { ...e, match: { status: "check", source: "spotify", track: { id: "li", uri: "spotify:track:li", name: "Lights", artists: [{ name: "SYNYMATA" }] } } };
  if (e.flags.id) return e;
  return { ...e, match: { status: "notFound", score: 10 } };
});
const all = () => crateInputs(entries, parsed.moments);
const rows = (x) => [...x.spotifyItems, ...x.scTracks, ...x.extraItems];
// SoundCloud rows are raw tracks here; CombinedPlaylist wraps them later.
const idOf = (i) => (i.track ? i.track.id : i.urn);

describe("crateInputs", () => {
  it("makes one row per play, each with its own key and set position", () => {
    const x = all();
    const r = rows(x);
    expect(r).toHaveLength(parsed.entries.length);
    expect(new Set(r.map((i) => i.__rowKey)).size).toBe(parsed.entries.length);
    expect(r.map((i) => i.__order).sort((a, b) => a - b)).toEqual(parsed.entries.map((e) => e.order));
    expect(x.spotifyItems.filter((i) => i.track.id === "sg")).toHaveLength(4);
    expect(x.spotifyFeatures).toEqual([{ id: "sg", key: 1, mode: 1, tempo: 140 }]);
    expect(x.scTracks[0]).toMatchObject({ urn: "soundcloud:tracks:5", __set: { tags: [] } });
  });

  it("shows unmatched and ID tracks as unplayable placeholders", () => {
    const x = all();
    x.extraItems.forEach((i) => {
      expect(i.__source).toBe("none");
      expect(i.track.uri).toBeNull();
      expect(i.track.id.startsWith(PLACEHOLDER_PREFIX)).toBe(true);
    });
    expect(x.extraItems.find((i) => i.__set.tags.includes("ID"))).toBeTruthy();
    const overdose = x.extraItems.find((i) => /Overdose/.test(i.track.name));
    expect(overdose.__set.tags).toEqual(["Unreleased", "Not found"]);
  });

  it("filters to first plays, checks or not found", () => {
    const r = rows(all());
    expect(setFilterOf({ unique: false, check: false, notFound: false })).toBeNull();
    const unique = r.filter(setFilterOf({ unique: true }));
    expect(unique.filter((i) => idOf(i) === "sg")).toHaveLength(1);
    expect(unique.filter((i) => i.__set.tags.includes("ID"))).toHaveLength(entries.filter((e) => e.flags.id).length);
    expect(r.filter(setFilterOf({ check: true })).map(idOf)).toEqual(["li"]);
    const missing = r.filter(setFilterOf({ notFound: true }));
    expect(missing).toHaveLength(entries.filter((e) => e.match && e.match.status === "notFound").length);
    expect(missing.every((i) => i.__set.status === "notFound")).toBe(true);
    expect(r.filter(setFilterOf({ check: true, notFound: true }))).toHaveLength(missing.length + 1);
  });

  it("tags notes and the previous moment's lead for key changes", () => {
    const r = rows(all());
    const withNotes = r.filter((i) => i.__set.notes.length);
    expect(withNotes.reduce((n, i) => n + i.__set.notes.length, 0)).toBe(parsed.moments.reduce((n, m) => n + m.notes.length, 0));
    const after = r.find((i) => i.__set.lead && i.__set.moment === parsed.entries.find((e) => e.title === "Summer's Gone" && e.layer === "a").moment + 1);
    expect(after.__set.prevLeadId).toBe("sg");
  });

  it("names neighboring leads the way the crate lists them, SoundCloud tracks by URN", () => {
    const flutters = parsed.entries.find((e) => e.remixer === "4URA");
    const sc = { status: "matched", source: "soundcloud", track: { urn: "soundcloud:tracks:9", id: 9, title: "Flutters (4URA Remix)", user: { username: "4URA" } } };
    const r = rows(crateInputs(entries.map((e) => (e.order === flutters.order ? { ...e, match: sc } : e)), parsed.moments));
    const leadOf = (m) => r.find((i) => i.__set.lead && i.__set.moment === m);
    expect(leadOf(flutters.moment + 1).__set.prevLeadId).toBe("soundcloud:tracks:9");
    expect(leadOf(flutters.moment - 1).__set.nextLeadId).toBe("soundcloud:tracks:9");
  });
});

describe("withContext", () => {
  it("adds a w/ row's hidden lead, once, marked as context", () => {
    const r = rows(all());
    const summerLayers = r.filter((i) => idOf(i) === "sg" && !i.__set.lead);
    const out = withContext(summerLayers, r);
    const ctx = out.filter((i) => i.__context);
    expect(ctx).toHaveLength(summerLayers.length);
    ctx.forEach((c) => expect(c.__set.lead).toBe(true));
    expect(new Set(out.map((i) => i.__rowKey)).size).toBe(out.length);
  });
});

describe("keyChange", () => {
  it("follows KeyTrack's harmonic rules", () => {
    expect(keyChange("8B", "8B")).toEqual({ label: "Same key", ok: true });
    expect(keyChange("8B", "8A")).toEqual({ label: "Relative", ok: true });
    expect(keyChange("8B", "9B")).toEqual({ label: "+1", ok: true });
    expect(keyChange("12A", "1A")).toEqual({ label: "+1", ok: true });
    expect(keyChange("1A", "12A")).toEqual({ label: "\u22121", ok: true });
    expect(keyChange("8B", "9A")).toEqual({ label: "Key jump", ok: false });
    expect(keyChange(null, "8B")).toBeNull();
  });
});
