import { containsName, isChannelUpload, namesMatch, titleKey, trackType, parseSoundcloudSlug } from "./names";
import { rollupGenres } from "./genres";
import { buildArtistIndex } from "./artistIndex";
import { editsByOthers, filterScUploads, selectDiscographyTracks } from "./discography";
import {
  decideLinks,
  isrcCandidates,
  libraryCandidates,
  linkRunWrites,
  mergeCandidates,
  recordEvidence,
  reviewFromStored,
  wikidataPairs,
} from "./linking";
import { buildArtistViews, filterArtists, newReleases, weekBucket } from "./artistModel";
import { dayMs, dropScCopies, mergeByRelease } from "./discoData";
import { mergeArtistMirror } from "./discoCache";

describe("track types", () => {
  it.each([
    ["Tidal", "Original"],
    ["Tidal (VIP)", "VIP"],
    ["Gravity (Subtronics Remix)", "Remix"],
    ["Kiso - Paper Wings (Kairo Flip)", "Flip"],
    ["Ghostlight (moss.wav Bootleg)", "Bootleg"],
    ["Low Orbit (Oberon Edit)", "Edit"],
    ["Low Orbit - Radio Edit", "Original"],
    ["Firewalk (Extended Mix)", "Extended"],
    ["Undertow x Riptide (Kairo Mashup)", "Mashup"],
    ["Remix The World", "Original"],
  ])("%s -> %s", (title, type) => {
    expect(trackType(title)).toBe(type);
  });
});

describe("same-title identity", () => {
  it("treats ' - Radio Edit' and '(Radio Edit)' as one title and ignores feature credits", () => {
    expect(titleKey("Afterglow - Radio Edit")).toBe(titleKey("Afterglow (Radio Edit)"));
    expect(titleKey("Afterglow (feat. Mira Kade)")).toBe(titleKey("Afterglow"));
  });
  it("keeps remixes distinct from the original", () => {
    expect(titleKey("Afterglow (Wooli Remix)")).not.toBe(titleKey("Afterglow"));
  });
  it("keeps remix credits that start with 'with', and a remix after a trailing feat.", () => {
    expect(titleKey("Heavenly (Feat. Parson James) (With Løve Remix)")).toBe(titleKey("Heavenly (With Løve Remix)"));
    expect(titleKey("Heavenly (With Løve Remix)")).not.toBe(titleKey("Heavenly"));
    expect(titleKey("Song feat. Mira (Kairo Remix)")).toBe(titleKey("Song (Kairo Remix)"));
  });
});

describe("new-release radar", () => {
  it("reads a date-only release day as that calendar day wherever you are", () => {
    expect(new Date(dayMs("2026-12-04")).getDate()).toBe(4);
  });
  it("shows a SoundCloud upload of a Spotify release once, as the Spotify release", () => {
    const sp = [{ id: "sp:1", title: "Trail Mix EP", trackKeys: ["trail mix ep|Original", "funny man|Original", "pressure|Original"] }];
    const sc = [{ id: "sc:a", title: "Funny Man" }, { id: "sc:b", title: "Funny Man (VIP)" }, { id: "sc:c", title: "Unreleased ID" }];
    expect(dropScCopies(sp, sc).map((r) => r.id)).toEqual(["sc:b", "sc:c"]);
  });
  it("lists a collab between two favorites once, credited to both", () => {
    const merged = mergeByRelease([
      { id: "sp:die4u", date: 2, artistKey: "sp:dabin" },
      { id: "sp:die4u", date: 2, artistKey: "sp:rayvolpe" },
      { id: "sp:older", date: 1, artistKey: "sp:dabin" },
    ]);
    expect(merged.map((r) => [r.id, r.artistKeys])).toEqual([
      ["sp:die4u", ["sp:dabin", "sp:rayvolpe"]],
      ["sp:older", ["sp:dabin"]],
    ]);
  });
});

describe("names", () => {
  it("matches account names written differently", () => {
    expect(namesMatch("Kai Wachi", "kaiwachi")).toBe(true);
    expect(namesMatch("Subtronics Official", "SUBTRONICS")).toBe(true);
    expect(namesMatch("Excision", "Excision Dubs Archive")).toBe(false);
  });
  it("finds a name inside a credit line", () => {
    expect(containsName("Subtronics x Kai Wachi - Tidal", "Kai Wachi")).toBe(true);
    expect(containsName("Sparky - Tidal", "Ark")).toBe(false);
  });
  it("reads profile slugs but not track URLs", () => {
    expect(parseSoundcloudSlug("https://soundcloud.com/four-tet")).toBe("four-tet");
    expect(parseSoundcloudSlug("https://soundcloud.com/four-tet/baby")).toBe(null);
  });
});

describe("label and channel uploads", () => {
  const up = (username, title, extra) => ({ user: { id: 1, username }, title, ...extra });
  it("flags a promo channel posting someone else's track", () => {
    expect(isChannelUpload(up("Lowly.", "Kiso - Paper Wings"))).toBe(true);
    expect(isChannelUpload(up("Bass Nation", "Tidal", { metadata_artist: "Subtronics" }))).toBe(true);
  });
  it("keeps the artist's own uploads, collabs and their remixes of others", () => {
    expect(isChannelUpload(up("Subtronics", "Tidal"))).toBe(false);
    expect(isChannelUpload(up("Subtronics", "Subtronics x Kai Wachi - Riptide"))).toBe(false);
    expect(isChannelUpload(up("KAIRO", "Subtronics - Tidal (Kairo Flip)"))).toBe(false);
  });
});

describe("genre roll-up", () => {
  it("rolls subgenres up to the crate genre list", () => {
    expect(rollupGenres([{ name: "riddim", weight: 2 }, { name: "tearout", weight: 2 }]).primary).toBe("Dubstep");
    expect(rollupGenres([{ name: "melodic bass", weight: 2 }]).primary).toBe("Melodic Dubstep");
    expect(rollupGenres([{ name: "electro house", weight: 2 }]).primary).toBe("Electro");
    expect(rollupGenres([{ name: "drum and bass", weight: 2 }]).primary).toBe("Drum & Bass");
  });
  it("picks the heaviest parent genre, and your pick overrides it", () => {
    const w = [{ name: "dubstep", weight: 2 }, { name: "Melodic Dubstep", weight: 3 }];
    expect(rollupGenres(w).primary).toBe("Melodic Dubstep");
    expect(rollupGenres(w, "Trap").primary).toBe("Trap");
  });
  it("falls back to Other and keeps raw names as subgenres", () => {
    const r = rollupGenres([{ name: "riddim", weight: 3 }, { name: "edm", weight: 5 }]);
    expect(r.subs).toEqual(["riddim"]);
    expect(rollupGenres([]).primary).toBe("Other");
  });
  it("keeps free-form tags that aren't genres out of the subgenres", () => {
    const r = rollupGenres([
      { name: "isoxo", weight: 4 },
      { name: "opheliarecords", weight: 3 },
      { name: "Dance & EDM", weight: 3 },
      { name: "riddim", weight: 2 },
      { name: "bedroom pop", weight: 1, trusted: true },
      { name: "singer songwriter", weight: 1, trusted: true },
    ]);
    expect(r.subs).toEqual(["riddim", "bedroom pop", "singer songwriter"]);
  });
  it("lets an artist's own Spotify genres outweigh a few tagged crates", () => {
    const spotifyCrates = ["c1", "c2"].map((id) => ({ id, items: [spItem(`t${id}`, "Song", [["G", "Gryffin"]])] }));
    const idx = buildArtistIndex({ spotifyCrates, crateGenres: { c1: ["Dubstep"], c2: ["Dubstep"] } });
    const [view] = buildArtistViews({
      artists: idx.artists,
      stored: new Map(),
      profiles: { G: { name: "Gryffin", genres: ["melodic bass", "future bass", "edm"] } },
    });
    expect(view.parent).toBe("Melodic Dubstep");
  });
});

const spItem = (id, name, artists, extra) => ({
  added_at: "2026-12-01T00:00:00Z",
  track: { id, name, artists: artists.map(([aid, an]) => ({ id: aid, name: an })), ...extra },
});

describe("artist index", () => {
  const spotifyCrates = [
    { id: "p1", items: [spItem("t1", "Tidal", [["A", "Subtronics"], ["B", "Kai Wachi"]], { external_ids: { isrc: "US123" } })] },
    { id: "hidden", items: [spItem("t2", "Secret", [["C", "Only Hidden"]])] },
  ];
  const scCrates = [
    {
      id: "sc:likes",
      tracks: [
        { id: 9, urn: "soundcloud:tracks:9", title: "Tidal (VIP)", user: { id: 77, username: "Subtronics" }, genre: "Dubstep", isrc: "US123" },
        { id: 10, urn: "soundcloud:tracks:10", title: "Kiso - Paper Wings", user: { id: 88, username: "Lowly." } },
        { id: 11, urn: "soundcloud:tracks:11", title: "Bootleg Thing", user: { id: 99, username: "moss.wav" } },
      ],
    },
  ];
  const idx = buildArtistIndex({ spotifyCrates, scCrates, hiddenCrateIds: new Set(["hidden"]) });

  it("counts every credited Spotify artist and leaves out hidden-only artists", () => {
    expect(idx.artists.has("sp:A")).toBe(true);
    expect(idx.artists.has("sp:B")).toBe(true);
    expect(idx.artists.has("sp:C")).toBe(false);
  });
  it("adds SoundCloud uploaders as their own artists but skips channel uploads", () => {
    expect(idx.artists.has("sc:99")).toBe(true);
    expect(idx.artists.has("sc:88")).toBe(false);
  });
  it("folds a linked SoundCloud account into its Spotify artist", () => {
    const linked = buildArtistIndex({ spotifyCrates, scCrates, scLinks: new Map([["77", "sp:A"]]) });
    expect(linked.artists.has("sc:77")).toBe(false);
    expect(linked.artists.get("sp:A").trackIds.size).toBe(2);
  });
  it("pairs every credited artist of a recording that's in both libraries", () => {
    const pairs = idx.isrcPairs.map((p) => `${p.spKey}|${p.user.id}`).sort();
    expect(pairs).toEqual(["sp:A|77", "sp:B|77"]);
  });
});

describe("discography", () => {
  const album = (id, type, date, artists, tracks) => ({
    id,
    album_type: type,
    release_date: date,
    artists: artists.map(([aid, an]) => ({ id: aid, name: an })),
    tracks: { items: tracks.map(([tid, name, ta]) => ({ id: tid, name, artists: ta.map(([aid, an]) => ({ id: aid, name: an })) })) },
  });
  const me = ["A", "Subtronics"];
  const albums = [
    album("single", "single", "2025-03-01", [me], [["s1", "Afterglow", [me]]]),
    album("lp", "album", "2025-09-01", [me], [["l1", "Afterglow", [me]], ["l2", "Riptide", [me]]]),
    album("va", "compilation", "2025-10-01", [["0LyfQWJT6nXafLPZqxe9Of", "Various Artists"]], [["v1", "Afterglow", [me]]]),
    album("rmx", "single", "2025-11-01", [["X", "Kiso"]], [["r1", "Gravity (Subtronics Remix)", [["X", "Kiso"], me]], ["r2", "Gravity", [["X", "Kiso"]]]]),
  ];
  const items = selectDiscographyTracks("A", albums);

  it("collapses the same title to its earliest release and keeps remixes", () => {
    const ids = items.map((i) => i.track.id);
    expect(ids).toEqual(["r1", "l2", "s1"]);
  });
  it("hides a SoundCloud copy of a Spotify release but keeps the VIP", () => {
    const sc = [
      { id: 1, urn: "u1", title: "Subtronics - Afterglow", user: { id: 77, username: "Subtronics" } },
      { id: 2, urn: "u2", title: "Afterglow (VIP)", user: { id: 77, username: "Subtronics" } },
    ];
    expect(filterScUploads(sc, items, ["Subtronics"]).map((t) => t.urn)).toEqual(["u2"]);
  });
  it("drops sets only when Disable Sets is on", () => {
    const set = [{ id: 3, urn: "u3", title: "Winter Mix", duration: 60 * 60 * 1000, user: { id: 77, username: "Subtronics" } }];
    expect(filterScUploads(set, [], ["Subtronics"], { hideSets: true })).toHaveLength(0);
    expect(filterScUploads(set, [], ["Subtronics"], { hideSets: false })).toHaveLength(1);
  });
  it("drops a label account's uploads of other artists but keeps the artist's own and their remixes", () => {
    const ovo = (title) => ({ id: title, urn: title, title, user: { id: 5, username: "OVO Sound" } });
    const kept = filterScUploads(
      [ovo("Drake - Hotline Bling"), ovo("PARTYNEXTDOOR - Recognize"), ovo("Gyalchester"), ovo("Someone - Song (Drake Remix)")],
      [],
      ["Drake", "OVO Sound"]
    ).map((t) => t.title);
    expect(kept).toEqual(["Drake - Hotline Bling", "Gyalchester", "Someone - Song (Drake Remix)"]);
  });
  it("finds other people's edits of the artist, not the artist's own uploads", () => {
    const found = editsByOthers(
      [
        { id: 4, urn: "e1", title: "Subtronics - Tidal (Kairo Flip)", user: { id: 5, username: "KAIRO" } },
        { id: 5, urn: "e2", title: "Subtronics - Tidal", user: { id: 6, username: "Reupload" } },
        { id: 6, urn: "e3", title: "Tidal (VIP)", user: { id: 77, username: "Subtronics" } },
      ],
      "Subtronics",
      ["77"]
    );
    expect(found.map((t) => t.urn)).toEqual(["e1"]);
  });
});

describe("linking", () => {
  const artists = new Map([
    ["sp:A", { key: "sp:A", name: "Subtronics", spotifyId: "A", scUsers: [], titles: new Set(["tidal"]) }],
    ["sc:77", { key: "sc:77", name: "SUBTRONICS", spotifyId: null, scUsers: [{ id: "77", username: "SUBTRONICS", permalink: "subtronics" }], titles: new Set(["tidal"]) }],
  ]);

  it("proposes exact-name matches from your own libraries for review, not auto-link", () => {
    const merged = mergeCandidates(libraryCandidates(artists));
    const [top] = merged.get("sp:A");
    expect(top.user.id).toBe("77");
    expect(top.strong).toBe(false);
  });
  it("auto-links on a matching ISRC only when the names agree", () => {
    const pairs = [
      { spKey: "sp:A", user: { id: "77", username: "SUBTRONICS" } },
      { spKey: "sp:A", user: { id: "88", username: "Cyclops Recordings" } },
    ];
    const merged = mergeCandidates(isrcCandidates(pairs, artists)).get("sp:A");
    expect(merged.find((c) => c.user.id === "77").strong).toBe(true);
    expect(merged.find((c) => c.user.id === "88").strong).toBe(false);
  });
  it("never re-suggests a dismissed account or one linked to another artist", () => {
    const raw = [
      { spKey: "sp:A", user: { id: "1" }, evidence: ["exactName"] },
      { spKey: "sp:A", user: { id: "2" }, evidence: ["exactName"] },
      { spKey: "sp:A", user: { id: "3" }, evidence: ["exactName"] },
    ];
    const merged = mergeCandidates(raw, {
      dismissed: new Map([["sp:A", new Set(["1"])]]),
      linkedTo: new Map([["2", "sp:Z"]]),
    });
    expect(merged.get("sp:A").map((c) => c.user.id)).toEqual(["3"]);
  });
  it("gives a contested account only to the artist whose name matches, and reviews it when no name does", () => {
    const strong = (spKey, id, username) => ({ spKey, user: { id, username }, evidence: ["musicbrainz"] });
    const names = { "sp:A": "Subtronics", "sp:B": "Kai Wachi" };
    const merged = mergeCandidates([strong("sp:A", "77", "Subtronics"), strong("sp:B", "77", "Subtronics")]);
    const { autoLinks, review } = decideLinks(merged, (k) => names[k]);
    expect(Array.from(autoLinks.keys())).toEqual(["sp:A"]);
    expect(autoLinks.get("sp:A")[0].via).toBe("MusicBrainz");
    expect(review.has("sp:B")).toBe(false);

    const nobody = decideLinks(mergeCandidates([strong("sp:A", "9", "Label"), strong("sp:B", "9", "Label")]), (k) => names[k]);
    expect(nobody.autoLinks.size).toBe(0);
    expect(Array.from(nobody.review.keys()).sort()).toEqual(["sp:A", "sp:B"]);
  });
  it("doesn't suggest an account for review once it linked to another artist", () => {
    const merged = mergeCandidates([
      { spKey: "sp:J", user: { id: "50", username: "Johnny Chay" }, evidence: ["profile"] },
      { spKey: "sp:K", user: { id: "50", username: "Johnny Chay" }, evidence: ["isrc"] },
      { spKey: "sp:K", user: { id: "51", username: "kevin chung" }, evidence: ["exactName"] },
    ]);
    const { autoLinks, review } = decideLinks(merged, (k) => ({ "sp:J": "Johnny Chay", "sp:K": "Kevin Chung" }[k]));
    expect(autoLinks.get("sp:J")[0].user.id).toBe("50");
    expect(review.get("sp:K").map((c) => c.user.id)).toEqual(["51"]);
  });
  it("ignores follower counts from the uploader copies embedded in tracks", () => {
    const idx = buildArtistIndex({
      scCrates: [{ id: "sc:l", tracks: [{ id: 1, title: "Tidal", user: { id: 7, username: "x", followers_count: 3284 } }] }],
    });
    expect(idx.artists.get("sc:7").scUsers[0].followers).toBe(null);
  });
  it("only trusts a Wikidata item that lists one profile on each side, unless the names agree", () => {
    const pairs = wikidataPairs([
      { item: "Q1", spotifyId: "main", soundcloudSlug: "four-tet" },
      { item: "Q1", spotifyId: "alias", soundcloudSlug: "four-tet" },
      { item: "Q2", spotifyId: "solo", soundcloudSlug: "solo-sc" },
    ]);
    expect(pairs.find((p) => p.spotifyId === "alias").unique).toBe(false);
    expect(pairs.find((p) => p.spotifyId === "solo").unique).toBe(true);
    expect(recordEvidence("wikidata", false, false)).toBe("wdAmbiguous");
    expect(recordEvidence("wikidata", false, true)).toBe("wikidata");
  });
  it("saves new links, changed review lists, and when artists were checked and searched", () => {
    const stored = new Map([
      ["sp:A", { name: "A", review: [{ user: { id: "1" }, evidence: ["exactName"], score: 40 }] }],
      ["sp:B", { name: "B", review: [{ user: { id: "2", followers: 5 }, evidence: ["mbAmbiguous"], score: 75 }] }],
      ["sp:C", { name: "C", review: [{ user: { id: "3" }, evidence: ["exactName"], score: 40 }] }],
    ]);
    const res = {
      autoLinks: new Map([["sp:A", [{ user: { id: "1", username: "a" }, via: "MusicBrainz" }]]]),
      review: new Map([
        ["sp:B", [{ user: { id: "2", followers: 5 }, evidence: ["mbAmbiguous"], score: 75 }]],
        ["sp:D", [{ user: { id: "4", username: "d" }, evidence: ["exactName"], score: 40.4 }]],
      ]),
      checked: ["sp:A", "sp:D"],
      searched: ["sp:D"],
    };
    const { docs, writes } = linkRunWrites(stored, res, { nameOf: (k) => `name ${k}`, now: 1000 });
    const w = new Map(writes);
    expect(w.get("sp:A")).toMatchObject({ notOnSc: false, review: [], checkedAt: 1000 });
    expect(w.get("sp:A").sc[0]).toMatchObject({ id: "1", username: "a", via: "MusicBrainz", at: 1000 });
    expect(w.has("sp:B")).toBe(false);
    expect(w.get("sp:C")).toEqual({ review: [] });
    expect(w.get("sp:D")).toMatchObject({ name: "name sp:D", checkedAt: 1000, searchedAt: 1000 });
    expect(w.get("sp:D").review).toEqual([
      {
        user: { id: "4", urn: "soundcloud:users:4", username: "d", permalink: "", permalinkUrl: "", avatar: null, followers: null, uploads: null },
        evidence: ["exactName"],
        score: 40,
      },
    ]);
    expect(docs.get("sp:A").name).toBe("A");
  });
  it("builds the review queue from the saved records, so every device shows the same one", () => {
    const stored = new Map([
      ["sp:A", { name: "A", review: [{ user: { id: "1" } }, { user: { id: "2" } }, { user: { id: "9" } }], dismissed: ["2"] }],
      ["sp:B", { name: "B", sc: [{ id: "9" }], review: [{ user: { id: "5" } }] }],
      ["sp:C", { name: "C", notOnSc: true, review: [{ user: { id: "6" } }] }],
    ]);
    const queue = reviewFromStored(stored);
    expect(Array.from(queue.keys())).toEqual(["sp:A"]);
    expect(queue.get("sp:A").map((c) => c.user.id)).toEqual(["1"]);
    expect(queue.get("sp:A")[0].artist).toBe("A");
  });
});

describe("artist views", () => {
  const artist = (key, name, tracks, extra) => ({
    key,
    name,
    spotifyId: key.startsWith("sp:") ? key.slice(3) : null,
    scUsers: key.startsWith("sc:") ? [{ id: key.slice(3), username: name }] : [],
    trackIds: new Set(Array.from({ length: tracks }, (_, i) => `${key}-${i}`)),
    titles: new Set(),
    crates: new Set(["p1"]),
    lastAddedAt: 0,
    rawGenres: new Map([["dubstep", 3]]),
    image: null,
    ...extra,
  });
  const artists = new Map([
    ["sp:A", artist("sp:A", "Subtronics", 40)],
    ["sp:B", artist("sp:B", "Kai Wachi", 10)],
    ["sp:C", artist("sp:C", "Excision", 25)],
    ["sp:D", artist("sp:D", "Virtual Riot", 5)],
    ["sc:9", artist("sc:9", "moss.wav", 3)],
  ]);
  const stored = new Map([
    ["sp:A", { sc: [{ id: "77", username: "subtronics" }] }],
    ["sp:C", { notOnSc: true }],
    ["sp:D", { favorite: true }],
    ["sp:X", { favorite: true, name: "Starred From Search" }],
  ]);
  const views = buildArtistViews({ artists, stored, review: new Map([["sp:B", [{}]]]) });
  const byKey = new Map(views.map((v) => [v.key, v]));

  it("files an artist with no genres under the genre that leads their playlists, but not from a mixed one", () => {
    const a = (key, crates, genre) => ({
      ...artist(key, key, 1),
      crates: new Set(crates),
      rawGenres: new Map(genre ? [[genre, 3]] : []),
    });
    const idx = new Map(
      [
        a("sp:a", ["riddim", "liked"], "dubstep"),
        a("sp:b", ["riddim", "liked"], "riddim"),
        a("sp:c", ["riddim", "liked"], "tearout"),
        a("sp:p", ["liked"], "pop"),
        a("sp:q", ["liked"], "hip hop"),
        a("sp:r", ["liked"], "house"),
        a("sp:s", ["liked"], "trance"),
        a("sp:t", ["liked"], "techno"),
        a("sp:x", ["riddim", "liked"]),
        a("sp:y", ["liked"]),
      ].map((v) => [v.key, v])
    );
    const views = new Map(buildArtistViews({ artists: idx, stored: new Map() }).map((v) => [v.key, v]));
    expect(views.get("sp:x").parent).toBe("Dubstep");
    expect(views.get("sp:y").parent).toBe("Other");
  });
  it("doesn't count an artist's own name as a genre tag", () => {
    const idx = buildArtistIndex({
      scCrates: [{ id: "sc:l", tracks: [{ id: 1, title: "Core", tag_list: '"RL Grime" trap', user: { id: 3, username: "RL Grime" } }] }],
    });
    expect(Array.from(idx.artists.get("sc:3").rawGenres.keys())).toEqual(["trap"]);
  });
  it("reports how each artist is linked to SoundCloud", () => {
    expect(byKey.get("sp:A").link).toBe("linked");
    expect(byKey.get("sp:B").link).toBe("review");
    expect(byKey.get("sp:C").link).toBe("not");
    expect(byKey.get("sp:D").link).toBe("none");
    expect(byKey.get("sc:9").link).toBe("sconly");
  });
  it("keeps favorites you starred outside your library", () => {
    expect(byKey.get("sp:X").external).toBe(true);
    expect(byKey.get("sp:X").name).toBe("Starred From Search");
  });
  it("pins favorites above artists with more tracks", () => {
    expect(filterArtists(views).map((v) => v.key).slice(0, 3)).toEqual(["sp:D", "sp:X", "sp:A"]);
  });
  it("counts a favorite's release as new only within 30 days and after your last visit", () => {
    const now = Date.UTC(2026, 11, 16);
    const day = 24 * 60 * 60 * 1000;
    const vk = new Map([
      ["sp:D", { favorite: true, lastOpenedAt: now - 5 * day }],
      ["sp:A", { favorite: false, lastOpenedAt: 0 }],
    ]);
    const radar = [
      { id: "new", artistKey: "sp:D", date: now - 2 * day },
      { id: "seen", artistKey: "sp:D", date: now - 8 * day },
      { id: "old", artistKey: "sp:D", date: now - 40 * day },
      { id: "notfav", artistKey: "sp:A", date: now - 1 * day },
    ];
    expect(newReleases(radar, vk, now).map((r) => r.id)).toEqual(["new"]);
  });
  it("groups the timeline by calendar week starting Monday", () => {
    const wed = new Date(2026, 11, 16, 12).getTime();
    expect(weekBucket(new Date(2026, 11, 14, 9).getTime(), wed)).toBe("This week");
    expect(weekBucket(new Date(2026, 11, 13, 9).getTime(), wed)).toBe("Last week");
    expect(weekBucket(new Date(2026, 11, 6, 9).getTime(), wed)).toBe("Earlier");
  });
});

describe("saved artists on this device", () => {
  const at = (seconds, nanoseconds = 0) => ({ seconds, nanoseconds });

  it("resumes after the newest server write, to the nanosecond", () => {
    const m = mergeArtistMirror(null, [
      { id: "sp:a", data: { name: "A", updatedAt: at(100, 5) } },
      { id: "sp:b", data: { name: "B", updatedAt: at(100, 9) } },
      { id: "sp:c", data: { name: "C", updatedAt: at(99, 999) } },
    ]);
    expect(m.since).toEqual({ s: 100, n: 9 });
    expect(m.artists["sp:a"]).toEqual({ name: "A" });
  });

  it("replaces changed records, keeps the rest, and never moves back in time", () => {
    const base = {
      artists: { "sp:a": { name: "A", favorite: true, tags: ["x"] }, "sp:b": { name: "B" } },
      since: { s: 200, n: 0 },
    };
    const m = mergeArtistMirror(base, [
      { id: "sp:a", data: { name: "A", favorite: false, updatedAt: at(250) } },
      { id: "sp:old", data: { name: "Old" } },
    ]);
    expect(m.artists["sp:a"]).toEqual({ name: "A", favorite: false });
    expect(m.artists["sp:b"]).toEqual({ name: "B" });
    expect(m.artists["sp:old"]).toEqual({ name: "Old" });
    expect(m.since).toEqual({ s: 250, n: 0 });
    expect(base.artists["sp:a"].favorite).toBe(true);
    expect(mergeArtistMirror(m, [{ id: "sp:b", data: { name: "B", updatedAt: at(240) } }]).since).toEqual({
      s: 250,
      n: 0,
    });
  });
});
