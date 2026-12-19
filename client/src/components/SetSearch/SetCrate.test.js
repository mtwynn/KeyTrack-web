import React from "react";
import fs from "fs";
import path from "path";
import { render, screen, fireEvent } from "@testing-library/react";

import { parseTracklist } from "../../utils/setsearch/parse";
import { initialEntries } from "../../utils/setsearch/importer";
import SetCrate from "./SetCrate";

jest.mock("../SoundCloud/ScAnalysis", () => ({ useScAnalysis: () => ({ analysis: {}, enqueueAll: () => {}, setBpmOverride: () => {} }) }));
jest.mock("../../utils/overrideStore", () => ({ getOverridesBulk: () => Promise.resolve({}), saveOverride: () => {} }));
jest.mock("./SetSearchContext", () => ({ useSetSearch: () => mockCtx }));

const RAW = fs.readFileSync(path.join(__dirname, "../../utils/setsearch/__fixtures__/dabin-redrocks-2026.txt"), "utf8");
const parsed = parseTracklist(RAW);
const entries = initialEntries(parsed.entries).map((e) => {
  if (e.title === "Summer's Gone" && e.type === "Original")
    return { ...e, match: { status: "matched", source: "spotify", track: { id: "sg", uri: "spotify:track:sg", name: "Summer's Gone", artists: [{ name: "Dabin" }], features: { key: 1, mode: 1, tempo: 140 } } } };
  if (e.listed === "In The End (ROY KNOX Remix) (Live Edit)")
    return { ...e, match: { status: "matched", source: "spotify", track: { id: "rk", uri: "spotify:track:rk", name: "In The End - ROY KNOX Remix", artists: [{ name: "Said The Sky" }, { name: "ROY KNOX" }] } } };
  if (e.remixer === "TELYKAST") return { ...e, match: { status: "matched", source: "soundcloud", track: { urn: "soundcloud:tracks:5", id: 5, title: "Medicine (TELYKAST Remix)", user: { username: "TELYKAST" } } } };
  if (e.flags.id) return e;
  return { ...e, match: { status: "notFound", score: 10 } };
});
// These render the whole crate view, which is slow in jsdom.
jest.setTimeout(15000);

let mockCtx;
const updatePlayer = jest.fn();
const onPlaySoundcloud = jest.fn();

beforeEach(() => {
  mockCtx = { running: null, loadData: () => Promise.resolve({ moments: parsed.moments, entries }), resume: jest.fn() };
  updatePlayer.mockReset();
  onPlaySoundcloud.mockReset();
  global.fetch = jest.fn(() => Promise.resolve({ status: 404, ok: false, json: () => Promise.resolve({}) }));
});

// Rows straight from the DOM: role queries are too slow over 100 table rows.
const bodyRows = () => Array.from(document.querySelectorAll("tbody tr"));
const rowWith = (text) => bodyRows().filter((r) => r.textContent.includes(text));

// Poll with real timers until `ok()` holds; the crate's search is debounced.
async function until(ok, ms = 4000) {
  const end = Date.now() + ms;
  while (!ok()) {
    if (Date.now() > end) throw new Error("timed out waiting for the crate to update");
    await new Promise((r) => setTimeout(r, 50));
  }
}

async function open() {
  render(<SetCrate id="s1" summary={{ title: "Dabin at Red Rocks", status: "done", source: { kind: "paste" } }} onClose={() => {}} updatePlayer={updatePlayer} onPlaySoundcloud={onPlaySoundcloud} userId="u1" />);
  await until(() => bodyRows().length > 0, 8000);
}

describe("SetCrate in the shared crate view", () => {
  it("lists every play in set order, with times and w/ layers", async () => {
    await open();
    expect(document.querySelector("thead th").textContent).toBe("Time");
    const rows = bodyRows();
    expect(rows[0].textContent).toContain("0:00");
    expect(rows[0].textContent).toContain("In The End (Stay In Bloom III Intro Mix)");
    expect(rows[1].textContent).toMatch(/^w\//);
    expect(rows[1].textContent).toContain("Komorebi");
    expect(rowWith("Summer's Gone").filter((r) => !r.textContent.includes("HALF BLOOD"))).toHaveLength(4);
  });

  it("names the edit the DJ played under the release it matched", async () => {
    await open();
    const [row] = rowWith("In The End - ROY KNOX Remix");
    expect(row.textContent).toMatch(/^1:30In The End - ROY KNOX RemixIn The End \(ROY KNOX Remix\) \(Live Edit\)Live edit/);
  });

  it("plays matched rows through the right player and never plays placeholders", async () => {
    await open();
    fireEvent.click(rowWith("In The End (Stay In Bloom III Intro Mix)")[0]);
    expect(updatePlayer).not.toHaveBeenCalled();
    expect(onPlaySoundcloud).not.toHaveBeenCalled();
    fireEvent.click(rowWith("Summer's Gone")[0]);
    expect(updatePlayer).toHaveBeenCalledWith(["spotify:track:sg"], true);
    fireEvent.click(rowWith("TELYKAST")[0]);
    expect(onPlaySoundcloud).toHaveBeenCalledWith(expect.objectContaining({ urn: "soundcloud:tracks:5" }));
  });

  it("filters to not-found tracks and to first plays, like any crate filter", async () => {
    await open();
    const dimmed = (r) => r.style.opacity === "0.45";
    const summer = () => rowWith("Summer's Gone").filter((r) => !r.textContent.includes("HALF BLOOD"));
    fireEvent.click(screen.getByRole("button", { name: /^Not found/ }));
    // Summer's Gone was found; at 48:09 it leads the HALF BLOOD remix, which
    // wasn't, so it stays above it, dimmed.
    await until(() => bodyRows().some(dimmed));
    expect(bodyRows().filter(dimmed).map((r) => r.textContent.slice(0, 5))).toEqual(["48:09"]);
    expect(bodyRows().filter((r) => !dimmed(r)).every((r) => r.textContent.includes("Not found"))).toBe(true);
    // Notes describe the whole set, so they hide while it's filtered.
    expect(bodyRows().some((r) => r.textContent.includes("\u2605"))).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: /^Not found/ }));
    fireEvent.click(screen.getByRole("button", { name: "Unique" }));
    // First plays only: the repeat at 48:09 comes back, dimmed, above the
    // remix's first play.
    await until(() => summer().length === 2);
    expect(summer().map(dimmed)).toEqual([false, true]);
    expect(summer()[1].textContent.slice(0, 5)).toBe("48:09");

    // Clear resets the set's filters too.
    fireEvent.click(document.querySelector('[aria-label="clear filters"]'));
    await until(() => summer().length === 4);
    expect(screen.getByRole("button", { name: "Unique" }).getAttribute("aria-pressed")).toBe("false");
  });

  it("finds w/ tracks by search and shows their leads dimmed for context", async () => {
    await open();
    fireEvent.change(screen.getByPlaceholderText("Search"), { target: { value: "summer" } });
    await until(() => bodyRows().length < 20);
    // 4 plays of Summer's Gone and its HALF BLOOD remix, plus the dimmed leads
    // of the three moments where it was only a w/ layer.
    expect(rowWith("Summer's Gone")).toHaveLength(5);
    const dimmed = bodyRows().filter((r) => r.style.opacity === "0.45");
    expect(dimmed.map((r) => r.textContent.slice(0, 4))).toEqual(["0:00", "12:1", "39:5"]);
    expect(bodyRows()).toHaveLength(8);
    const layered = rowWith("Summer's Gone").filter((r) => r.textContent.startsWith("w/"));
    expect(layered).toHaveLength(parsed.entries.filter((e) => e.title === "Summer's Gone" && e.layer !== "a").length);
    layered.forEach((r) => expect(r.textContent).not.toContain("w/ In The End"));
  });

  it("puts times above the titles on phones instead of adding a column", async () => {
    const matchMedia = window.matchMedia;
    // Every max-width query matches, as on a phone.
    window.matchMedia = (query) => ({ matches: query.includes("max-width"), media: query, addListener() {}, removeListener() {} });
    try {
      await open();
      expect(Array.from(document.querySelectorAll("thead th")).map((th) => th.textContent.trim())).toEqual(["Track", "Key", "BPM"]);
      const [lead, layer] = bodyRows();
      expect(lead.querySelectorAll("td")).toHaveLength(3);
      expect(lead.querySelector("td").textContent).toMatch(/^0:00In The End \(Stay In Bloom III Intro Mix\)/);
      expect(layer.querySelector("td").textContent).toMatch(/^w\/Komorebi/);
    } finally {
      window.matchMedia = matchMedia;
    }
  });

  it("lists every track flat when sorted another way, naming each layer's lead", async () => {
    await open();
    fireEvent.mouseDown(screen.getByText("Set order"));
    fireEvent.click(await screen.findByRole("option", { name: "Track name" }));
    await until(() => !bodyRows()[0].textContent.includes("In The End (Stay In Bloom"));
    const layered = rowWith("Komorebi")[0];
    expect(layered.textContent).toContain("w/ In The End (Stay In Bloom III Intro Mix)");
    expect(layered.textContent).toContain("0:00");
  });
});
