import { trackLink, resolveTrackLink, applyFix, fixedMatch } from "./fix";

const SP = "4uLU6hMCjMI75M1A2tKUQC";

describe("trackLink", () => {
  it("reads Spotify track links and URIs", () => {
    expect(trackLink(`https://open.spotify.com/track/${SP}?si=a1b2c3`)).toEqual({ source: "spotify", id: SP });
    expect(trackLink(`  https://open.spotify.com/intl-de/track/${SP}  `)).toEqual({ source: "spotify", id: SP });
    expect(trackLink(`spotify:track:${SP}`)).toEqual({ source: "spotify", id: SP });
  });

  it("reads SoundCloud track links, private ones and share links included", () => {
    expect(trackLink("https://soundcloud.com/dabin/medicine-telykast-remix?utm_source=clipboard")).toEqual({ source: "soundcloud", url: "https://soundcloud.com/dabin/medicine-telykast-remix" });
    expect(trackLink("https://m.soundcloud.com/dabin/medicine")).toEqual({ source: "soundcloud", url: "https://soundcloud.com/dabin/medicine" });
    expect(trackLink("https://soundcloud.com/dabin/medicine/s-AbC123")).toEqual({ source: "soundcloud", url: "https://soundcloud.com/dabin/medicine/s-AbC123" });
    expect(trackLink("https://on.soundcloud.com/x7Yz9")).toEqual({ source: "soundcloud", url: "https://on.soundcloud.com/x7Yz9" });
  });

  it("turns down links that aren't one track", () => {
    [
      `https://open.spotify.com/album/${SP}`,
      `https://open.spotify.com/playlist/${SP}`,
      "https://open.spotify.com/track/short",
      "https://soundcloud.com/dabin",
      "https://soundcloud.com/dabin/sets/redemption",
      "https://soundcloud.com/dabin/likes",
      "https://www.youtube.com/watch?v=LjEvYcep_A4",
      "Dabin - Medicine",
      "",
    ].forEach((s) => expect(trackLink(s)).toBeNull());
  });
});

describe("resolveTrackLink", () => {
  it("looks a Spotify track up by id", async () => {
    const getSpotifyTrack = jest.fn(() => Promise.resolve({ id: SP, uri: `spotify:track:${SP}`, name: "Medicine", artists: [{ id: "a", name: "Dabin" }], album: { images: [] }, duration_ms: 200000 }));
    const out = await resolveTrackLink({ source: "spotify", id: SP }, { getSpotifyTrack });
    expect(getSpotifyTrack).toHaveBeenCalledWith(SP);
    expect(out).toMatchObject({ source: "spotify", track: { id: SP, name: "Medicine", artists: [{ name: "Dabin" }] } });
  });

  it("looks a SoundCloud link up, and only takes a track", async () => {
    const resolveSoundcloud = jest.fn((url) => Promise.resolve(url.includes("sets") ? { kind: "playlist" } : { kind: "track", id: 5, urn: "soundcloud:tracks:5", title: "Medicine (TELYKAST Remix)", user: { username: "TELYKAST" } }));
    const out = await resolveTrackLink({ source: "soundcloud", url: "https://soundcloud.com/telykast/medicine" }, { resolveSoundcloud });
    expect(out).toMatchObject({ source: "soundcloud", track: { urn: "soundcloud:tracks:5", title: "Medicine (TELYKAST Remix)", user: { username: "TELYKAST" } } });
    expect(await resolveTrackLink({ source: "soundcloud", url: "https://soundcloud.com/telykast/sets/x" }, { resolveSoundcloud })).toBeNull();
  });
});

describe("applyFix", () => {
  const entry = (order, title, extra = {}) => ({ order, moment: order, layer: "a", title, base: title, extras: [], artists: ["Dabin"], featured: [], type: "Original", remixer: null, flags: { id: false }, match: { status: "check" }, ...extra });
  const entries = [entry(1, "Summer's Gone"), entry(2, "Medicine"), entry(3, "Summer's Gone"), entry(4, "ID", { flags: { id: true }, match: { status: "id" } }), entry(5, "ID", { flags: { id: true }, match: { status: "id" } })];
  const match = fixedMatch({ source: "spotify", track: { id: "sg" }, score: 70 });

  it("fixes every play of the track, and nothing else", () => {
    const next = applyFix(entries, 3, match);
    expect(next.map((e) => e.match.status)).toEqual(["confirmed", "check", "confirmed", "id", "id"]);
    expect(next[0].match).toEqual({ status: "confirmed", source: "spotify", track: { id: "sg" }, score: 70, manual: true });
    expect(entries[0].match.status).toBe("check");
  });

  it("names one ID without touching the other IDs", () => {
    expect(applyFix(entries, 4, match).map((e) => e.match.status)).toEqual(["check", "check", "check", "confirmed", "id"]);
  });
});
