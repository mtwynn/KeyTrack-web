import { runLinkPipeline } from "./linkPipeline";
import { discoPost } from "./discoData";

// No network or pacing, and a lookup cache that lasts across runs like the
// device's IndexedDB does.
const mockTables = new Map();
jest.mock("./discoData", () => ({
  ...jest.requireActual("./discoData"),
  discoPost: jest.fn(),
  scPaced: (fn) => fn(),
}));
jest.mock("./discoCache", () => ({
  ...jest.requireActual("./discoCache"),
  openTable: async (key) => {
    if (!mockTables.has(key)) mockTables.set(key, {});
    const data = mockTables.get(key);
    return {
      get: (id, ttl) => {
        const e = data[id];
        return e && !(ttl && Date.now() - e.at > ttl) ? e : null;
      },
      set: (id, value) => {
        data[id] = { ...value, at: Date.now() };
      },
      all: () => data,
      flush: async () => {},
    };
  },
}));

// Artist n has more tracks than artist n + 1, so runs take them in order.
const library = (count) =>
  new Map(
    Array.from({ length: count }, (_, i) => {
      const n = i + 1;
      const a = {
        key: `sp:${n}`,
        name: `Artist ${n}`,
        spotifyId: String(n),
        scUsers: [],
        titles: new Set(),
        trackIds: new Set(Array.from({ length: count - i }, (_, t) => `${n}-${t}`)),
      };
      return [a.key, a];
    })
  );

// SoundCloud: no search results, no profile links, every account exists.
const scBackend = async (path) => {
  if (path.startsWith("/soundcloud/search/users")) return { collection: [] };
  if (path.endsWith("/web-profiles")) return [];
  const user = path.match(/^\/soundcloud\/users\/soundcloud%3Ausers%3A(\d+)$/);
  if (user) return { id: Number(user[1]), username: `user ${user[1]}`, followers_count: 5 };
  return null;
};
const scFetch = jest.fn();
const searches = () => scFetch.mock.calls.filter(([p]) => p.startsWith("/soundcloud/search/users")).length;
const run = (artists, stored) =>
  runLinkPipeline({ artists, isrcPairs: [], stored, scFetch, discoApi: "", spotifyWebApi: null, spotifyRetry: null });

// CRA resets mock implementations before each test, so they're set here.
beforeEach(() => {
  mockTables.clear();
  scFetch.mockImplementation(scBackend);
  discoPost.mockImplementation(async (base, path) =>
    path === "/discosearch/wikidata" ? { pairs: [] } : path === "/discosearch/mb/urls" ? { results: [] } : {}
  );
});

describe("linking runs", () => {
  it("searches up to 150 new artists a run and picks up where it left off, even on another device", async () => {
    const artists = library(160);
    const first = await run(artists, new Map());
    expect(first.checked).toHaveLength(160);
    expect(first.searched).toHaveLength(150);
    expect(searches()).toBe(150);

    // What the app saves from the run, read back on a device with no cache.
    const now = Date.now();
    const stored = new Map(first.checked.map((key) => [key, { checkedAt: now }]));
    first.searched.forEach((key) => (stored.get(key).searchedAt = now));
    mockTables.clear();
    scFetch.mockClear();
    discoPost.mockClear();

    const second = await run(artists, stored);
    expect(discoPost).not.toHaveBeenCalled();
    expect(searches()).toBe(10);
    expect(second.searched.sort()).toEqual(Array.from({ length: 10 }, (_, i) => `sp:${151 + i}`).sort());
  });

  it("leaves an artist due when MusicBrainz didn't answer for it", async () => {
    discoPost.mockImplementation(async (base, path, body) => {
      if (path === "/discosearch/mb/urls") {
        return { results: body.urls.map((url) => ({ url, artists: [{ id: `mb-${url.split("/").pop()}` }] })) };
      }
      if (path === "/discosearch/mb/artists") {
        if (body.mbids.includes("mb-11")) throw new Error("MusicBrainz is busy");
        return { artists: body.mbids.map((id) => ({ id, name: "", urls: [], genres: [] })), missing: [] };
      }
      return { pairs: [] };
    });
    const res = await run(library(11), new Map());
    expect(res.checked).toHaveLength(10);
    expect(res.checked).not.toContain("sp:11");
  });

  it("leaves an artist due when its SoundCloud account couldn't be looked up", async () => {
    discoPost.mockImplementation(async (base, path, body) => {
      if (path === "/discosearch/mb/urls") {
        return { results: body.urls.map((url) => ({ url, artists: [{ id: `mb-${url.split("/").pop()}` }] })) };
      }
      if (path === "/discosearch/mb/artists") {
        return {
          artists: body.mbids.map((id) => ({
            id,
            name: "",
            urls: [{ type: "soundcloud", url: `https://soundcloud.com/artist-${id.slice(3)}` }],
            genres: [],
          })),
          missing: [],
        };
      }
      return { pairs: [] };
    });
    scFetch.mockImplementation(async (path) => {
      if (path.includes("artist-2")) throw Object.assign(new Error("SoundCloud is down"), { response: { status: 503 } });
      if (path.startsWith("/soundcloud/resolve")) {
        const n = decodeURIComponent(path).match(/artist-(\d+)/)[1];
        return { kind: "user", id: 700 + Number(n), username: `Artist ${n}`, permalink: `artist-${n}` };
      }
      return scBackend(path);
    });
    const res = await run(library(3), new Map());
    expect(res.autoLinks.get("sp:1")[0].user.id).toBe("701");
    expect(res.autoLinks.has("sp:2")).toBe(false);
    expect(res.checked.sort()).toEqual(["sp:1", "sp:3"]);
  });

  it("keeps accounts already up for review when a run finds nothing new on them", async () => {
    const now = Date.now();
    const stored = new Map([
      [
        "sp:1",
        {
          checkedAt: now,
          searchedAt: now,
          review: [{ user: { id: "77", username: "A One", followers: 5 }, evidence: ["mbAmbiguous"], score: 80 }],
        },
      ],
    ]);
    const res = await run(library(1), stored);
    expect(res.review.get("sp:1").map((c) => c.user.id)).toEqual(["77"]);
    expect(res.checked).toEqual([]);
    expect(discoPost).not.toHaveBeenCalled();
  });
});
