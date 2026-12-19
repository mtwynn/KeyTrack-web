import { youtubeId } from "./youtube";

describe("youtubeId", () => {
  it("reads the link forms people paste", () => {
    ["https://www.youtube.com/watch?v=LjEvYcep_A4", "youtube.com/watch?v=LjEvYcep_A4&t=90s", "https://youtu.be/LjEvYcep_A4?t=12", "https://www.youtube.com/live/LjEvYcep_A4?si=x", "https://m.youtube.com/watch?v=LjEvYcep_A4", "LjEvYcep_A4"].forEach((l) =>
      expect(youtubeId(l)).toBe("LjEvYcep_A4")
    );
  });
  it("rejects other links", () => {
    ["", "https://www.1001tracklists.com/tracklist/1fbz13w9/x.html", "https://example.com/watch?v=LjEvYcep_A4", "https://youtube.com/watch?v=short", "not a link"].forEach((l) => expect(youtubeId(l)).toBeNull());
  });
});
