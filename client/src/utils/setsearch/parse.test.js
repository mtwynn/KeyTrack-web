import fs from "fs";
import path from "path";
import { parseTracklist, identityOf, toSeconds } from "./parse";

const RAW = fs.readFileSync(path.join(__dirname, "__fixtures__", "dabin-redrocks-2026.txt"), "utf8");
// Expected counts come from the raw text itself, not from the parser.
const count = (re) => (RAW.match(re) || []).length;
const TIMESTAMP_LINKS = count(/\[\d{1,2}(?::\d{2}){1,2}\]\(/g);
const LOWER_WITH = count(/\sw\/\s/g);
const ID_ID = count(/\bID - ID\b/g);
const STAGE_NOTES = count(/\[[A-Z0-9 &().'/-]*(ON STAGE|LIVE|PROPOSAL)[A-Z0-9 &().'/-]*\]/g);

describe("parseTracklist on the Dabin Red Rocks comment", () => {
  const set = parseTracklist(RAW);
  const find = (title, from = 0) => set.entries.find((e, i) => i >= from && e.title === title);

  it("finds one moment per timestamp, in increasing order", () => {
    expect(TIMESTAMP_LINKS).toBe(76);
    expect(set.moments).toHaveLength(TIMESTAMP_LINKS);
    expect(set.timed).toBe(true);
    expect(set.monotonic).toBe(true);
    set.moments.forEach((m, i) => i && expect(m.t).toBeGreaterThan(set.moments[i - 1].t));
    expect(set.moments[0]).toMatchObject({ ts: "0:00", t: 0 });
    expect(set.moments[75]).toMatchObject({ ts: "1:50:47", t: toSeconds("1:50:47") });
  });

  it("makes one entry per lead plus one per lowercase w/ layer", () => {
    expect(LOWER_WITH).toBe(52);
    expect(set.entries).toHaveLength(TIMESTAMP_LINKS + LOWER_WITH);
    set.entries.forEach((e, i) => expect(e.order).toBe(i + 1));
    expect(set.entries.filter((e) => e.layer === "a")).toHaveLength(TIMESTAMP_LINKS);
  });

  it("keeps stage moments as notes, not tracks", () => {
    expect(set.moments.flatMap((m) => m.notes)).toHaveLength(STAGE_NOTES);
    expect(set.moments.flatMap((m) => m.notes)).toContain("DABIN LIVE GUITAR");
    expect(set.entries.some((e) => /ON STAGE|LIVE GUITAR/.test(e.raw))).toBe(false);
  });

  it("keeps ID tracks as placeholders", () => {
    const ids = set.entries.filter((e) => e.flags.id);
    expect(ids).toHaveLength(ID_ID);
    ids.forEach((e) => expect(identityOf(e)).toBeNull());
  });

  it("reads versions, DJ-only edits, ID remixes and unreleased tracks", () => {
    expect(find("In The End")).toMatchObject({ artists: ["Said The Sky", "Dabin"], featured: ["Clara Mae"], type: "Original" });
    expect(find("In The End").flags.djOnly).toEqual(["Stay In Bloom III Intro Mix"]);
    const at130 = set.moments.findIndex((m) => m.ts === "1:30");
    const lead130 = set.entries.find((e) => e.moment === at130 && e.layer === "a");
    expect(lead130).toMatchObject({ title: "In The End", type: "Remix", remixer: "ROY KNOX", listed: "In The End (ROY KNOX Remix) (Live Edit)" });
    expect(lead130.flags.djOnly).toEqual(["Live Edit"]);
    expect(find("Runaway (U & I)")).toMatchObject({ type: "Remix", remixer: "Dillon Francis" });
    expect(find("Cinema")).toMatchObject({ type: "Edit", remixer: "Paper Skies", baseVersion: { type: "Remix", remixer: "Skrillex" } });
    expect(find("FUCK THE SPEAKERZ UP", 0)).toMatchObject({ artists: ["ISOxo"] });
    const inherited = set.entries.filter((e) => e.base === "FUCK THE SPEAKERZ UP")[1];
    expect(inherited).toMatchObject({ artists: ["ISOxo"], type: "Remix", remixer: "MY BAD & SOUL VALIENT" });
    expect(inherited.flags.inferredArtist).toBe(true);
    expect(set.entries.find((e) => e.base === "Hollow" && e.remixer === "VNDETTA")).toMatchObject({ type: "VIP" });
    expect(set.entries.find((e) => e.base === "Smoke Signals")).toMatchObject({ type: "VIP", remixer: "Dabin & Skybreak" });
    expect(set.entries.find((e) => e.base === "Medicine" && e.flags.idVersion)).toBeTruthy();
    expect(set.entries.filter((e) => e.flags.unreleased)).toHaveLength(count(/\(UNRELEASED\)/g));
    expect(set.entries.find((e) => e.base === "Feel Like").flags.djOnly).toEqual(["2026 VIP Edit"]);
  });

  it("treats every play of a track as the same track, and Acoustic as its own", () => {
    const summer = set.entries.filter((e) => e.title === "Summer's Gone" && e.type === "Original");
    expect(summer).toHaveLength(4);
    expect(new Set(summer.map(identityOf)).size).toBe(1);
    const alive = identityOf(set.entries.find((e) => e.title === "Alive"));
    const acoustic = identityOf(set.entries.find((e) => e.title === "Alive (Acoustic)"));
    expect(alive).not.toBe(acoustic);
  });
});

// The ILLENIUM Lost Lands comment writes each time in brackets ("[00:00]"),
// linked or not, and its stage notes without brackets.
const LL_RAW = fs.readFileSync(path.join(__dirname, "__fixtures__", "illenium-lost-lands-2026.txt"), "utf8");
// As a text box gets it when copied from YouTube (link text only), and with
// one time per line.
const LL_PLAIN = LL_RAW.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1");
const LL_LINES = LL_PLAIN.replace(/\s+(?=\[\d{1,2}(?::\d{2}){1,2}\])/g, "\n");
const llCount = (re) => (LL_RAW.match(re) || []).length;
const LL_TIMES = llCount(/\[\[\d{1,2}(?::\d{2}){1,2}\]\(/g);
const LL_WITH = llCount(/\sw\/\s/g);
const LL_IDS = llCount(/ - ID(?= \[\[| w\/ |\s*$)/g);
const LL_ON_STAGE = LL_RAW.match(/[A-Z][A-Z &]+ ON STAGE/g) || [];

describe("parseTracklist on the ILLENIUM Lost Lands comment", () => {
  const set = parseTracklist(LL_RAW);
  const at = (ts, layer = "a") => {
    const moment = set.moments.findIndex((m) => m.ts === ts);
    return set.entries.find((e) => e.moment === moment && e.layer === layer);
  };

  it("reads times in brackets as times, linked or not, on one line or many", () => {
    expect(LL_TIMES).toBe(46);
    expect(set.moments).toHaveLength(LL_TIMES);
    expect(set.entries).toHaveLength(LL_TIMES + LL_WITH);
    expect(set.moments[0]).toMatchObject({ ts: "00:00", t: 0 });
    expect(set.moments[LL_TIMES - 1]).toMatchObject({ ts: "1:00:05", t: toSeconds("1:00:05") });
    expect(set.monotonic).toBe(true);
    expect(parseTracklist(LL_PLAIN)).toEqual(set);
    expect(parseTracklist(LL_LINES)).toEqual(set);
  });

  it("keeps the brackets off the tracks on either side of a time", () => {
    set.entries.forEach((e) => {
      [e.raw, e.listed, e.title, ...e.artists].forEach((s) => expect(s).not.toMatch(/[[\]]/));
    });
    expect(at("00:00")).toMatchObject({ artists: ["ILLENIUM"], title: "Lost Lands 2026 Intro" });
    expect(at("2:45")).toMatchObject({ artists: ["HEKLER", "Saint Miller"], title: "RUN IT BACK" });
    expect(at("8:55", "b")).toMatchObject({ artists: ["ILLENIUM", "Ellie Goulding"], title: "Don't Want Your Love (Acappella)" });
  });

  it("keeps stage notes without brackets as notes, and all-capitals titles as titles", () => {
    expect(LL_ON_STAGE).toHaveLength(3);
    expect(set.moments.flatMap((m) => m.notes)).toEqual(LL_ON_STAGE);
    expect(set.entries.some((e) => /ON STAGE/.test(e.raw))).toBe(false);
    expect(at("5:57", "b")).toMatchObject({ title: "Thicc Boi", flags: { idVersion: true } });
    expect(at("51:24", "b")).toMatchObject({ artists: ["ILLENIUM"], title: "Nightlight" });
    const caps = parseTracklist("0:00 HEKLER - RUN IT BACK 2:00 Ray Volpe - Throw It Up");
    expect(caps.entries.map((e) => e.title)).toEqual(["RUN IT BACK", "Throw It Up"]);
    expect(caps.moments.flatMap((m) => m.notes)).toEqual([]);
  });

  it("keeps an artist's unidentified track as an ID, with its artist", () => {
    const ids = set.entries.filter((e) => e.flags.id);
    expect(ids).toHaveLength(LL_IDS);
    expect(at("34:14")).toMatchObject({ title: "ID", artists: ["Crankdat"], flags: { id: true } });
    expect(at("40:00")).toMatchObject({ artists: ["ILLENIUM", "Wooli"], featured: ["Grabbitz"], flags: { id: true } });
    ids.forEach((e) => expect(identityOf(e)).toBeNull());
  });
});

describe("parseTracklist on other formats", () => {
  it("reads times in parentheses", () => {
    const set = parseTracklist("(0:00) Artist A - One (2:00) Artist B - Two (Someone Remix)");
    expect(set.moments.map((m) => m.ts)).toEqual(["0:00", "2:00"]);
    expect(set.entries.map((e) => e.title)).toEqual(["One", "Two"]);
    expect(set.entries[1]).toMatchObject({ artists: ["Artist B"], type: "Remix", remixer: "Someone" });
  });

  it("reads plain timestamped lines", () => {
    const set = parseTracklist("0:00 Artist A - One\n3:15 Artist B - Two w/ Artist C - Three\n1:02:03 Artist D - Four");
    expect(set.moments.map((m) => m.t)).toEqual([0, 195, 3723]);
    expect(set.entries.map((e) => `${e.moment}${e.layer} ${e.title}`)).toEqual(["0a One", "1a Two", "1b Three", "2a Four"]);
  });

  it("reads numbered lines without timestamps, joining w/ lines", () => {
    const set = parseTracklist("1. Artist A - One\n2. Artist B - Two\nw/ Artist C - Three\n3) Artist D - Four (Someone Remix)");
    expect(set.timed).toBe(false);
    expect(set.moments).toHaveLength(3);
    expect(set.entries.map((e) => e.title)).toEqual(["One", "Two", "Three", "Four"]);
    expect(set.entries[3]).toMatchObject({ type: "Remix", remixer: "Someone" });
  });

  it("ignores impossible times and times glued to other numbers", () => {
    const set = parseTracklist("0:00 A - One 1:75 is not a time 12:34:56:78 neither 2:00 B - Two");
    expect(set.moments.map((m) => m.ts)).toEqual(["0:00", "2:00"]);
  });
});
