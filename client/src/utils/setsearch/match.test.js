import fs from "fs";
import path from "path";
import { parseTracklist } from "./parse";
import { matchEntry, scoreCandidate, spotifyCandidate, makeSpotifySearch, QuotaError, MATCHED, CHECK } from "./match";

const RAW = fs.readFileSync(path.join(__dirname, "__fixtures__", "dabin-redrocks-2026.txt"), "utf8");
const set = parseTracklist(RAW);
const entry = (pred) => set.entries.find(pred);

const sp = (id, name, artists, extra = {}) => ({ id, uri: `spotify:track:${id}`, name, artists: artists.map((n) => ({ name: n })), duration_ms: 210000, album: { images: [] }, is_playable: true, ...extra });
const sc = (id, title, username, extra = {}) => ({ id, urn: `soundcloud:tracks:${id}`, title, user: { username }, duration: 240000, access: "playable", ...extra });

// Fake search I/O: returns canned results and counts calls per source.
function fakeSearch({ spotify = [], soundcloud = [] }) {
  const calls = { spotify: 0, soundcloud: 0 };
  return {
    calls,
    searchSpotify: async () => {
      calls.spotify++;
      return spotify;
    },
    searchSoundcloud: async () => {
      calls.soundcloud++;
      return soundcloud;
    },
  };
}

const inTheEndRemix = entry((e) => e.title === "In The End" && e.remixer === "ROY KNOX");
const inTheEnd = entry((e) => e.title === "In The End" && e.type === "Original");
const original = sp("orig", "In The End", ["Said The Sky", "Dabin", "Clara Mae"]);
const royKnox = sp("rk", "In The End - ROY KNOX Remix", ["Said The Sky", "Dabin", "Clara Mae", "ROY KNOX"]);

describe("matchEntry", () => {
  it("picks the ROY KNOX remix over the original", async () => {
    const io = fakeSearch({ spotify: [original, royKnox] });
    const m = await matchEntry(inTheEndRemix, io);
    expect(m).toMatchObject({ status: "matched", source: "spotify" });
    expect(m.track.id).toBe("rk");
  });

  it("matches the original for a DJ-only intro mix", async () => {
    const m = await matchEntry(inTheEnd, fakeSearch({ spotify: [royKnox, original] }));
    expect(m.status).toBe("matched");
    expect(m.track.id).toBe("orig");
  });

  it("rejects an upload longer than 6 minutes", async () => {
    const feelAlive = entry((e) => e.title === "Feel Alive" && e.type === "Original");
    const liveSet = sc(9, "ILLENIUM & Dabin - Feel Alive (Live at Red Rocks full set)", "Some Fan", { duration: 62 * 60 * 1000 });
    const m = await matchEntry(feelAlive, fakeSearch({ soundcloud: [liveSet] }));
    expect(m.status).toBe("notFound");
    expect(m.score).toBeLessThan(CHECK);
  });

  it("keeps the original as a fallback to check when the remix isn't found", async () => {
    const m = await matchEntry(inTheEndRemix, fakeSearch({ spotify: [original] }));
    expect(m.status).toBe("check");
    expect(m.track.id).toBe("orig");
  });

  it("does not accept a different remix", async () => {
    const other = sp("other", "In The End - Someone Else Remix", ["Said The Sky", "Dabin", "Someone Else"]);
    expect((await matchEntry(inTheEndRemix, fakeSearch({ spotify: [other] }))).status).toBe("notFound");
  });

  it("never searches for ID tracks", async () => {
    const io = fakeSearch({ spotify: [original] });
    expect(await matchEntry(entry((e) => e.flags.id), io)).toEqual({ status: "id" });
    expect(io.calls).toEqual({ spotify: 0, soundcloud: 0 });
  });

  it("searches SoundCloud for remixes, but not for an original Spotify already matched", async () => {
    const remixIo = fakeSearch({ spotify: [royKnox] });
    await matchEntry(inTheEndRemix, remixIo);
    expect(remixIo.calls.soundcloud).toBe(1);
    const originalIo = fakeSearch({ spotify: [original] });
    await matchEntry(inTheEnd, originalIo);
    expect(originalIo.calls.soundcloud).toBe(0);
  });

  it("finds bootlegs on SoundCloud and gives ties to Spotify", async () => {
    const telykast = entry((e) => e.title === "Medicine" && e.remixer === "TELYKAST");
    const onSc = sc(5, "Dabin & Keenan Te - Medicine (TELYKAST Remix)", "TELYKAST");
    expect((await matchEntry(telykast, fakeSearch({ soundcloud: [onSc] }))).source).toBe("soundcloud");
    const onSp = sp("tk", "Medicine - TELYKAST Remix", ["Dabin", "Keenan Te", "TELYKAST"]);
    expect(scoreCandidate(telykast, spotifyCandidate(onSp))).toBe(100);
    const both = await matchEntry(telykast, fakeSearch({ spotify: [onSp], soundcloud: [onSc] }));
    expect(both.source).toBe("spotify");
  });

  it("keeps Alive (Acoustic) apart from Alive", async () => {
    const acousticEntry = entry((e) => e.title === "Alive (Acoustic)");
    const alive = sp("alive", "Alive", ["Dabin", "RUNN"]);
    const acoustic = sp("ac", "Alive - Acoustic", ["Dabin", "RUNN"]);
    expect((await matchEntry(acousticEntry, fakeSearch({ spotify: [alive, acoustic] }))).track.id).toBe("ac");
    const aliveEntry = entry((e) => e.title === "Alive" && e.type === "Original");
    expect((await matchEntry(aliveEntry, fakeSearch({ spotify: [acoustic, alive] }))).track.id).toBe("alive");
  });

  it("asks for a check when the title only partly matches", async () => {
    const pushIt = entry((e) => e.base === "Push It BBY TEST DRIVE");
    const m = await matchEntry(pushIt, fakeSearch({ spotify: [sp("pi", "Push It", ["ENTROPY"])] }));
    expect(m.status).toBe("check");
    expect(m.score).toBeGreaterThanOrEqual(CHECK);
    expect(m.score).toBeLessThan(MATCHED);
  });

  it("doesn't take a longer title that merely contains a short one", async () => {
    const lights = entry((e) => e.title === "Lights" && e.artists.includes("SYNYMATA"));
    const m = await matchEntry(lights, fakeSearch({ spotify: [sp("lo", "Lights Out", ["SYNYMATA"])] }));
    expect(m.status).toBe("notFound");
  });

  it("prefers the listed base remix when the played edit isn't out", async () => {
    const cinema = entry((e) => e.base === "Cinema");
    const orig = sp("c0", "Cinema", ["Benny Benassi", "Gary Go"]);
    const skrillex = sp("c1", "Cinema - Skrillex Remix", ["Benny Benassi", "Gary Go", "Skrillex"]);
    expect((await matchEntry(cinema, fakeSearch({ spotify: [orig, skrillex] }))).track.id).toBe("c1");
  });
});

describe("makeSpotifySearch", () => {
  const retry = (fn) => fn();
  it("turns QUOTA_EXCEEDED into a QuotaError", async () => {
    const api = { searchTracks: async () => Promise.reject({ status: 429, response: '{"error":{"status":429,"reason":"QUOTA_EXCEEDED"}}' }) };
    await expect(makeSpotifySearch(api, retry)("q")).rejects.toBeInstanceOf(QuotaError);
  });
  it("leaves ordinary rate limits to the retry wrapper", async () => {
    const api = { searchTracks: async () => Promise.reject({ status: 429, response: '{"error":{"status":429}}' }) };
    await expect(makeSpotifySearch(api, retry)("q")).rejects.toMatchObject({ status: 429 });
  });
  it("returns the tracks it found", async () => {
    const api = { searchTracks: async (q, opts) => ({ tracks: { items: [original] }, opts }) };
    expect(await makeSpotifySearch(api, retry)("q")).toEqual([original]);
  });
});
