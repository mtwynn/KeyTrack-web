import fs from "fs";
import path from "path";
import { parseTracklist, identityOf } from "./parse";
import { QuotaError } from "./match";
import { runImport, initialEntries, countsOf } from "./importer";

const RAW = fs.readFileSync(path.join(__dirname, "__fixtures__", "dabin-redrocks-2026.txt"), "utf8");
const parsed = parseTracklist(RAW);
const distinctTracks = new Set(parsed.entries.filter((e) => !e.flags.id).map(identityOf)).size;

// One Spotify hit for Summer's Gone; everything else finds nothing.
const summer = { id: "sg", uri: "spotify:track:sg", name: "Summer's Gone", artists: [{ name: "Dabin" }, { name: "frosttop" }, { name: "Tiffany Day" }], duration_ms: 200000, album: { images: [] } };
function fakeIo({ failAt, quotaAt } = {}) {
  const calls = { lookups: 0, spotify: 0, saves: [] };
  let lookup = 0;
  return {
    calls,
    searchSpotify: async (q) => {
      calls.spotify += 1;
      if (/^track:/.test(q)) {
        lookup += 1;
        calls.lookups = lookup;
        if (quotaAt && lookup === quotaAt) throw new QuotaError();
        if (failAt && lookup === failAt) throw new Error("network");
      }
      return /Summer's Gone/.test(q) ? [summer] : [];
    },
    searchSoundcloud: async () => [],
    fetchFeatures: async (ids) => ids.map((id) => ({ id, key: 1, mode: 1, tempo: 140, energy: 0.8, danceability: 0.5, valence: 0.4, extra: "dropped" })),
    save: async (s) => calls.saves.push({ status: s.status, pending: countsOf(s.entries).pending }),
  };
}

describe("runImport", () => {
  it("looks up each distinct track once and copies the result to every play", async () => {
    const io = fakeIo();
    const res = await runImport({ entries: initialEntries(parsed.entries), ...io, saveEvery: 25 });
    expect(io.calls.lookups).toBe(distinctTracks);
    const plays = res.entries.filter((e) => e.title === "Summer's Gone" && e.type === "Original");
    expect(plays).toHaveLength(4);
    plays.forEach((p) => expect(p.match).toMatchObject({ status: "matched", source: "spotify" }));
    expect(plays[0].match.track.features).toEqual({ key: 1, mode: 1, tempo: 140, energy: 0.8, danceability: 0.5, valence: 0.4 });
    expect(res.status).toBe("done");
    expect(res.counts.pending).toBe(0);
    expect(res.counts.matched + res.counts.check + res.counts.notFound + res.counts.ids).toBe(parsed.entries.length);
    expect(io.calls.saves.length).toBe(Math.floor(distinctTracks / 25) + 1);
    expect(io.calls.saves[io.calls.saves.length - 1]).toEqual({ status: "done", pending: 0 });
  });

  it("pauses on Spotify's quota and resumes with only what's pending", async () => {
    const io = fakeIo({ quotaAt: 6 });
    const first = await runImport({ entries: initialEntries(parsed.entries), ...io });
    expect(first).toMatchObject({ status: "paused", quota: true });
    expect(first.counts.pending).toBeGreaterThan(0);
    const again = fakeIo();
    const second = await runImport({ entries: first.entries, ...again });
    expect(again.calls.lookups).toBe(distinctTracks - 5);
    expect(second.status).toBe("done");
  });

  it("leaves a failed lookup pending and ends paused", async () => {
    const io = fakeIo({ failAt: 3 });
    const res = await runImport({ entries: initialEntries(parsed.entries), ...io });
    expect(res.status).toBe("paused");
    expect(res.counts.pending).toBeGreaterThan(0);
    expect(io.calls.lookups).toBe(distinctTracks);
  });

  it("stops when asked", async () => {
    const io = fakeIo();
    const res = await runImport({ entries: initialEntries(parsed.entries), ...io, shouldStop: () => true });
    expect(res.status).toBe("paused");
    expect(io.calls.lookups).toBe(0);
  });
});
