import fs from "fs";
import path from "path";
import { parseTracklist } from "./parse";
import { momentAt, upNext, savedPosition, savePosition, watchUrl } from "./theater";

const { moments } = parseTracklist(fs.readFileSync(path.join(__dirname, "__fixtures__", "dabin-redrocks-2026.txt"), "utf8"));
const at = (ts) => moments.findIndex((m) => m.ts === ts);

describe("momentAt", () => {
  it("finds the moment playing at a time in the set", () => {
    expect(momentAt(moments, 0)).toBe(0);
    expect(momentAt(moments, 89)).toBe(0);
    expect(momentAt(moments, 90)).toBe(at("1:30"));
    expect(momentAt(moments, 12 * 60 + 40)).toBe(at("12:15"));
    expect(momentAt(moments, 6 * 3600)).toBe(moments.length - 1);
  });

  it("has nothing before the first time or without times", () => {
    expect(momentAt([{ t: 30 }, { t: 60 }], 10)).toBe(-1);
    expect(momentAt([{ t: null }, { t: null }], 100)).toBe(-1);
    expect(momentAt(moments, null)).toBe(-1);
  });

  it("goes by time when the tracklist lists them out of order", () => {
    expect(momentAt([{ t: 0 }, { t: 200 }, { t: 100 }], 250)).toBe(1);
    expect(momentAt([{ t: 0 }, { t: 200 }, { t: 100 }], 150)).toBe(2);
  });
});

describe("upNext", () => {
  it("lists the next timed moments", () => {
    expect(upNext(moments, at("12:15"))).toEqual([1, 2, 3, 4].map((d) => at("12:15") + d));
    expect(upNext(moments, -1, 2)).toEqual([0, 1]);
    expect(upNext(moments, moments.length - 2)).toEqual([moments.length - 1]);
    expect(upNext([{ t: 0 }, { t: null }, { t: 50 }], 0)).toEqual([2]);
  });
});

describe("saved position", () => {
  it("keeps where a set's video was left, per set", () => {
    expect(savedPosition("a")).toBe(0);
    savePosition("a", 735.4);
    savePosition("b", 90);
    expect(savedPosition("a")).toBe(735);
    expect(savedPosition("b")).toBe(90);
    savePosition("a", 0);
    expect(savedPosition("a")).toBe(0);
  });
});

it("links to the video at a time", () => {
  expect(watchUrl("LjEvYcep_A4", 735.9)).toBe("https://www.youtube.com/watch?v=LjEvYcep_A4&t=735s");
  expect(watchUrl("LjEvYcep_A4", 0)).toBe("https://www.youtube.com/watch?v=LjEvYcep_A4");
});
