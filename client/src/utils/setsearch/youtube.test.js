import fs from "fs";
import path from "path";
import { youtubeId, tracklistChoices } from "./youtube";
import { parseTracklist } from "./parse";

describe("youtubeId", () => {
  it("reads the link forms people paste", () => {
    ["https://www.youtube.com/watch?v=LjEvYcep_A4", "youtube.com/watch?v=LjEvYcep_A4&t=90s", "https://youtu.be/LjEvYcep_A4?t=12", "https://www.youtube.com/live/LjEvYcep_A4?si=x", "https://m.youtube.com/watch?v=LjEvYcep_A4", "LjEvYcep_A4"].forEach((l) =>
      expect(youtubeId(l)).toBe("LjEvYcep_A4")
    );
  });

  describe("YouTube tracklist selection", () => {
    const list = "0:00 A - One\n1:00 B - Two\n2:00 C - Three\n3:00 D - Four\n4:00 E - Five";
    it("prefers longer tracklists, breaks ties by likes, and rejects chatter and out-of-order times", () => {
      const comments = [
        { text: list, likes: 2 },
        { text: list.replace("One", "Intro"), likes: 10 },
        { text: `${list}\n0:00 More - Music`, likes: 99 },
        { text: "0:00 intro 1:00 wow 2:00 yay 3:00 cool 4:00 great 5:00 what 6:00 yes", likes: 90 },
      ];
      const choices = tracklistChoices({ description: `Set\n${list}\n5:00 F - Six\n\nTour dates`, comments });
      expect(choices.map((c) => c.moments)).toEqual([6, 5, 5]);
      expect(choices[0].text).toMatch(/Six$/);
      expect(choices[1].text).toContain("Intro");
      expect(tracklistChoices({ description: "No tracklist", comments: [] })).toEqual([]);
    });

    it("prefers layered coverage over one extra timestamp, but not a much shorter set with many layers", () => {
      const layered = list.replace("One", "One w/ G - Seven w/ H - Eight");
      const longer = `${list}\n5:00 F - Six`;
      const [best] = tracklistChoices({ description: longer, comments: [{ text: layered, likes: 0 }] });
      expect(best.text).toBe(layered);
      const complete = `${longer}\n6:00 G - Seven`;
      const [full] = tracklistChoices({ description: complete, comments: [{ text: `${layered} w/ I - Nine`, likes: 20 }] });
      expect(full.text).toBe(complete);
    });

    it.each([["dabin-redrocks-2026", 76, 128], ["illenium-lost-lands-2026", 46, 77]])("recognizes %s as a public comment", (name, times, rows) => {
      const raw = fs.readFileSync(path.join(__dirname, "__fixtures__", `${name}.txt`), "utf8");
      const text = raw.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1");
      const [best] = tracklistChoices({ description: list, comments: [{ text, likes: 0 }] });
      expect(best.kind).toBe("comment");
      expect(best.moments).toBe(times);
      const parsed = parseTracklist(best.text);
      expect(parsed.entries).toHaveLength(rows);
      expect(parsed.entries).toEqual(parseTracklist(raw).entries);
    });
  });
  it("rejects other links", () => {
    ["", "https://www.1001tracklists.com/tracklist/1fbz13w9/x.html", "https://example.com/watch?v=LjEvYcep_A4", "https://youtube.com/watch?v=short", "not a link"].forEach((l) => expect(youtubeId(l)).toBeNull());
  });
});
