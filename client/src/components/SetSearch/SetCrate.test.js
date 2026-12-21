import React from "react";
import fs from "fs";
import path from "path";
import { render, screen, fireEvent, within } from "@testing-library/react";

import { parseTracklist } from "../../utils/setsearch/parse";
import { savePosition } from "../../utils/setsearch/theater";
import { initialEntries } from "../../utils/setsearch/importer";
import { applyFix, fixedMatch, removedMatch } from "../../utils/setsearch/fix";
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
// A set filter chip (rows' Check and Not found tags are buttons too).
const setFilter = (name) => within(document.querySelector('[aria-label="Set filters"]')).getByRole("button", { name });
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

async function open(source = { kind: "paste" }, props = {}) {
  const view = render(
    <SetCrate id="s1" summary={{ title: "Dabin at Red Rocks", status: "done", source }} onClose={() => {}} updatePlayer={updatePlayer} onPlaySoundcloud={onPlaySoundcloud} userId="u1" {...props} />
  );
  await until(() => bodyRows().length > 0, 8000);
  return view;
}

describe("SetCrate in the shared crate view", () => {
  it("lists every play in set order, with times and w/ layers", async () => {
    await open();
    expect(document.querySelector("thead th").textContent).toBe("Time");
    // Without a video, times are just times.
    expect(document.querySelector('[aria-label^="Play the video"]')).toBeNull();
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
    fireEvent.click(setFilter(/^Not found/));
    // Summer's Gone was found; at 48:09 it leads the HALF BLOOD remix, which
    // wasn't, so it stays above it, dimmed.
    await until(() => bodyRows().some(dimmed));
    expect(bodyRows().filter(dimmed).map((r) => r.textContent.slice(0, 5))).toEqual(["48:09"]);
    expect(bodyRows().filter((r) => !dimmed(r)).every((r) => r.textContent.includes("Not found"))).toBe(true);
    // Notes describe the whole set, so they hide while it's filtered.
    expect(bodyRows().some((r) => r.textContent.includes("\u2605"))).toBe(false);

    fireEvent.click(setFilter(/^Not found/));
    fireEvent.click(setFilter("Unique"));
    // First plays only: the repeat at 48:09 comes back, dimmed, above the
    // remix's first play.
    await until(() => summer().length === 2);
    expect(summer().map(dimmed)).toEqual([false, true]);
    expect(summer()[1].textContent.slice(0, 5)).toBe("48:09");

    // Clear resets the set's filters too.
    fireEvent.click(document.querySelector('[aria-label="clear filters"]'));
    await until(() => summer().length === 4);
    expect(setFilter("Unique").getAttribute("aria-pressed")).toBe("false");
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

// A stand-in for the YouTube IFrame Player API: swaps its element for a frame
// and is ready right away; seek, play and pause report state changes like the
// real one.
let mockPlayers;
class FakePlayer {
  constructor(el, opts) {
    this.opts = opts;
    this.time = opts.playerVars.start || 0;
    this.seekTo = jest.fn((s) => {
      this.time = s;
    });
    // A stalled player buffers and never gets to playing.
    this.playVideo = jest.fn(() => this.opts.events.onStateChange({ data: this.stalled ? 3 : 1 }));
    this.pauseVideo = jest.fn(() => this.opts.events.onStateChange({ data: 2 }));
    this.frame = document.createElement("iframe");
    el.replaceWith(this.frame);
    this.destroy = jest.fn(() => this.frame.remove());
    mockPlayers.push(this);
    setTimeout(() => opts.events.onReady({ target: this }), 0);
  }
  getCurrentTime() {
    return this.time;
  }
}

describe("SetCrate theater for a set with a YouTube video", () => {
  const video = { kind: "paste", url: "https://www.youtube.com/watch?v=LjEvYcep_A4", videoId: "LjEvYcep_A4" };
  const matchMedia = window.matchMedia;
  // A portrait screen 1440px wide (wide) or 390px (narrow): wide ones put the
  // video beside the list, narrow ones on top of it.
  const screenIs = (wide) => {
    const width = wide ? 1440 : 390;
    const holds = (part) =>
      !/orientation:\s*landscape/.test(part) &&
      (part.match(/(min|max)-width:\s*[\d.]+px/g) || []).every((c) => {
        const [, kind, px] = /(min|max)-width:\s*([\d.]+)px/.exec(c);
        return kind === "min" ? width >= +px : width <= +px;
      });
    window.matchMedia = (query) => ({ matches: query.split(",").some(holds), media: query, addListener() {}, removeListener() {} });
  };
  const inSetFilters = (el) => !!el.closest('[aria-label="Set filters"]');
  const moment = (ts) => parsed.moments.findIndex((m) => m.ts === ts);
  // Role queries are too slow over every row's buttons.
  const timeButton = (ts) => document.querySelector(`button[aria-label="Play the video from ${ts}"]`);
  const leadRow = (ts) => timeButton(ts).closest("tr");
  const ready = () => until(() => mockPlayers.length > 0 && mockPlayers[mockPlayers.length - 1].opts.events && true);

  beforeEach(() => {
    mockPlayers = [];
    window.YT = { Player: FakePlayer };
    window.localStorage.clear();
    screenIs(true);
  });
  afterEach(() => {
    delete window.YT;
    window.matchMedia = matchMedia;
  });

  it("plays the video from a time, lights that moment up and lists what's next", async () => {
    const onPauseAppAudio = jest.fn();
    await open(video, { onPauseAppAudio });
    await ready();
    await new Promise((r) => setTimeout(r, 10));
    fireEvent.click(timeButton("12:15"));
    const player = mockPlayers[0];
    expect(player.seekTo).toHaveBeenCalledWith(parsed.moments[moment("12:15")].t, true);
    expect(player.playVideo).toHaveBeenCalled();
    // One sound at a time: KeyTrack's players pause.
    expect(onPauseAppAudio).toHaveBeenCalledTimes(1);
    await until(() => leadRow("12:15").style.background !== "");
    expect(leadRow("12:15").style.background).toBe("rgba(30, 215, 96, 0.12)");
    expect(leadRow("13:00").style.background).not.toBe("rgba(30, 215, 96, 0.12)");
    expect(screen.getByText("Up next")).toBeTruthy();
    const cards = Array.from(document.querySelectorAll("aside button")).filter((b) => /^\d/.test(b.textContent));
    expect(cards.map((c) => c.textContent.slice(0, 5))).toEqual(["13:00", "14:00", "15:00", "17:32"]);
    // The SoundCloud analysis card moves clear of the video's column.
    expect(document.body.classList.contains("kt-theater-aside")).toBe(true);
  });

  it("lights a moment up as soon as its time is clicked, before the video plays", async () => {
    await open(video);
    await ready();
    await new Promise((r) => setTimeout(r, 10));
    mockPlayers[0].stalled = true;
    fireEvent.click(timeButton("12:15"));
    await until(() => leadRow("12:15").style.background === "rgba(30, 215, 96, 0.12)");
  });

  it("keeps the moment playing in view until the list is scrolled by hand", async () => {
    const scrollBy = jest.fn();
    Element.prototype.scrollBy = scrollBy;
    try {
      await open(video);
      await ready();
      await new Promise((r) => setTimeout(r, 10));
      fireEvent.click(timeButton("12:15"));
      await until(() => scrollBy.mock.calls.length > 0);
      expect(scrollBy.mock.instances[0].classList.contains("MuiDialog-paper")).toBe(true);
      fireEvent.wheel(leadRow("13:00"));
      expect(screen.getByText("Follow").getAttribute("aria-pressed")).toBe("false");
      // The video plays on without moving the list, until Follow is back on.
      mockPlayers[0].time = parsed.moments[moment("15:00")].t;
      await until(() => leadRow("15:00").style.background !== "");
      expect(scrollBy).toHaveBeenCalledTimes(1);
      fireEvent.click(screen.getByText("Follow"));
      await until(() => scrollBy.mock.calls.length === 2);
    } finally {
      delete Element.prototype.scrollBy;
    }
  });

  it("pauses the video for a track and resumes it, and pauses when KeyTrack's players start", async () => {
    const view = await open(video, { appAudioStarts: 0 });
    await ready();
    await new Promise((r) => setTimeout(r, 10));
    fireEvent.click(timeButton("0:00"));
    const player = mockPlayers[0];
    fireEvent.click(rowWith("Summer's Gone")[0]);
    expect(updatePlayer).toHaveBeenCalledWith(["spotify:track:sg"], true);
    expect(player.pauseVideo).toHaveBeenCalledTimes(1);
    fireEvent.click(await screen.findByText("Resume video"));
    expect(player.playVideo).toHaveBeenCalledTimes(2);
    expect(screen.queryByText("Resume video")).toBeNull();
    // The Spotify or SoundCloud bar started on its own.
    view.rerender(
      <SetCrate id="s1" summary={{ title: "Dabin at Red Rocks", status: "done", source: video }} onClose={() => {}} updatePlayer={updatePlayer} onPlaySoundcloud={onPlaySoundcloud} userId="u1" appAudioStarts={1} />
    );
    expect(player.pauseVideo).toHaveBeenCalledTimes(2);
  });

  it("picks up where the video was left on this device", async () => {
    savePosition("s1", parsed.moments[moment("12:15")].t + 20);
    await open(video);
    await ready();
    expect(mockPlayers[0].opts.playerVars.start).toBe(parsed.moments[moment("12:15")].t + 20);
    await until(() => leadRow("12:15").style.background === "rgba(30, 215, 96, 0.12)");
  });

  it("puts the video on top on narrow screens, and a time brings a hidden video back", async () => {
    screenIs(false);
    await open(video);
    await ready();
    expect(document.querySelector("aside")).toBeNull();
    expect(document.body.classList.contains("kt-theater-aside")).toBe(false);
    expect(screen.getByText("NEXT")).toBeTruthy();
    // The Studio | Deck switch doesn't add a line to the pinned bar.
    expect(inSetFilters(screen.getByText("Deck"))).toBe(false);
    fireEvent.click(screen.getByText("Hide video"));
    expect(mockPlayers[0].destroy).toHaveBeenCalled();
    fireEvent.click(timeButton("1:30"));
    await until(() => mockPlayers.length === 2);
    await until(() => mockPlayers[1].seekTo.mock.calls.length > 0);
    expect(mockPlayers[1].seekTo).toHaveBeenCalledWith(90, true);
    expect(screen.getByText("Hide video")).toBeTruthy();
  });

  it("switches between Studio and Deck without stopping the video, and keeps the choice on this device", async () => {
    const view = await open(video);
    await ready();
    await new Promise((r) => setTimeout(r, 10));
    fireEvent.click(timeButton("12:15"));
    expect(document.querySelector(".kt-deck")).toBeNull();
    expect(inSetFilters(screen.getByText("Deck"))).toBe(true);
    fireEvent.click(screen.getByText("Deck"));
    expect(document.querySelector(".kt-deck")).not.toBeNull();
    expect(screen.getByText("Deck").getAttribute("aria-pressed")).toBe("true");
    // The same player plays on.
    expect(mockPlayers).toHaveLength(1);
    expect(mockPlayers[0].destroy).not.toHaveBeenCalled();
    fireEvent.click(rowWith("Summer's Gone")[0]);
    expect(updatePlayer).toHaveBeenCalledWith(["spotify:track:sg"], true);
    // Opened again on this device, the crate is still in Deck.
    view.unmount();
    await open(video);
    expect(document.querySelector(".kt-deck")).not.toBeNull();
    fireEvent.click(screen.getByText("Studio"));
    expect(document.querySelector(".kt-deck")).toBeNull();
    expect(window.localStorage.getItem("keytrack_set_skin")).toBe("studio");
  });

  it("offers YouTube when the video can't play here", async () => {
    const openWindow = jest.spyOn(window, "open").mockImplementation(() => null);
    await open(video);
    await ready();
    mockPlayers[0].opts.events.onError({ data: 150 });
    const link = (await screen.findByText(/Watch on YouTube/)).closest("a");
    expect(link.getAttribute("href")).toBe("https://www.youtube.com/watch?v=LjEvYcep_A4");
    // YouTube's own error frame doesn't linger under the message.
    expect(document.querySelector("iframe")).toBeNull();
    fireEvent.click(timeButton("1:30"));
    expect(openWindow).toHaveBeenCalledWith("https://www.youtube.com/watch?v=LjEvYcep_A4&t=90s", "_blank", "noopener,noreferrer");
  });
});

describe("SetCrate changing a track", () => {
  // Summer's Gone (played 4 times) comes back as a Check.
  const sgCheck = entries.map((e) => (e.title === "Summer's Gone" && e.type === "Original" ? { ...e, match: { ...e.match, status: "check", score: 62, alts: [] } } : e));
  const firstSg = sgCheck.find((e) => e.match.status === "check");
  const radio = { source: "spotify", track: { id: "sg2", uri: "spotify:track:sg2", name: "Summer's Gone - Radio Edit", artists: [{ name: "Dabin" }] } };
  const checks = () => bodyRows().filter((r) => Array.from(r.querySelectorAll("button")).some((b) => b.textContent === "Check"));
  const tag = (row, text) => Array.from(row.querySelectorAll("button")).find((b) => b.textContent === text);
  const changeButtons = () => document.querySelectorAll('button[aria-label="Change track"]');

  beforeEach(() => {
    mockCtx.loadData = () => Promise.resolve({ moments: parsed.moments, entries: sgCheck });
    mockCtx.scConnected = true;
    mockCtx.resolveLink = jest.fn(() => Promise.resolve(radio));
    mockCtx.fixMatch = jest.fn((id, data, order, choice) => Promise.resolve(applyFix(data.entries, order, choice ? fixedMatch(choice) : removedMatch())));
  });

  it("replaces a Check match with a pasted link, on every play of that track", async () => {
    await open();
    expect(checks()).toHaveLength(4);
    fireEvent.click(tag(checks()[0], "Check"));
    fireEvent.change(await screen.findByLabelText("Spotify or SoundCloud link"), { target: { value: "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC" } });
    fireEvent.click(await screen.findByLabelText("Use Summer's Gone - Radio Edit"));
    await until(() => rowWith("Summer's Gone - Radio Edit").length === 4);
    expect(mockCtx.fixMatch).toHaveBeenCalledWith("s1", { moments: parsed.moments, entries: sgCheck }, firstSg.order, radio);
    expect(checks()).toHaveLength(0);
    expect(screen.queryByText("Change track")).toBeNull();
  });

  it("keeps a Check as it is, and removes a wrong match from any track's row", async () => {
    await open();
    fireEvent.click(tag(checks()[0], "Check"));
    fireEvent.click(await screen.findByText("Keep"));
    await until(() => checks().length === 0);
    expect(mockCtx.fixMatch.mock.calls[0][3]).toMatchObject({ source: "spotify", track: { id: "sg" }, score: 62 });
    expect(rowWith("Summer's Gone").filter((r) => r.textContent.startsWith("w/Summer's Gone"))).toHaveLength(4);

    fireEvent.click(rowWith("In The End - ROY KNOX Remix")[0].querySelector('button[aria-label="Change track"]'));
    expect(screen.queryByText("Keep")).toBeNull();
    fireEvent.click(screen.getByText("Remove match"));
    await until(() => rowWith("In The End (ROY KNOX Remix) (Live Edit)").some((r) => tag(r, "Not found")));
    expect(mockCtx.fixMatch.mock.calls[1][3]).toBeNull();
  });

  it("offers no changes while the set is still matching", async () => {
    mockCtx.running = { id: "s1", done: 3, total: 9, moments: parsed.moments, entries: sgCheck };
    await open();
    expect(checks()).toHaveLength(0);
    expect(changeButtons()).toHaveLength(0);
    expect(bodyRows().filter((r) => r.textContent.includes("Check"))).toHaveLength(4);
  });
});
