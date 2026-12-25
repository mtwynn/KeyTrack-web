import { parseTracklist } from "./parse";

// YouTube links for Set Search: the 11-character video ID from the link forms
// people paste, and the video's keyless thumbnail.
const ID = /^[A-Za-z0-9_-]{11}$/;

export function youtubeId(link) {
  const s = String(link || "").trim();
  if (!s) return null;
  if (ID.test(s)) return s;
  let u;
  try {
    u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
  } catch (e) {
    return null;
  }
  const host = u.hostname.replace(/^(www|m|music)\./, "");
  let id = null;
  if (host === "youtu.be") id = u.pathname.split("/")[1];
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    if (u.pathname === "/watch") id = u.searchParams.get("v");
    else {
      const m = /^\/(live|shorts|embed|v)\/([^/?#]+)/.exec(u.pathname);
      if (m) id = m[2];
    }
  }
  return id && ID.test(id) ? id : null;
}

export const youtubeThumb = (id) => (id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : null);

// Ignore chapter lists and timestamp reactions. Count the moments the crate
// will actually import, not the number of timestamp-shaped strings.
export function tracklistChoices({ description, comments }) {
  const choices = [];
  const seen = new Set();
  const add = (raw, kind, likes) => {
    if (!raw) return;
    // Descriptions often end with a separate block of tour dates or credits.
    const blocks = raw.trim().split(/\r?\n\s*\r?\n/);
    while (blocks.length > 1 && !/\d:\d\d|w\/\s/i.test(blocks[blocks.length - 1])) blocks.pop();
    const text = blocks.join("\n\n");
    if (seen.has(text)) return;
    const { moments, entries, monotonic } = parseTracklist(text);
    if (!monotonic || moments.length < 5) return;
    const songs = entries.filter((e) => e.layer === "a" && e.artists.length && e.title);
    if (songs.length < moments.length / 2) return;
    seen.add(text);
    choices.push({ kind, text, moments: moments.length, tracks: entries.length, likes });
  };
  add(description, "description", 0);
  comments.forEach(({ text, likes }) => add(text, "comment", likes));
  // One comment may split a mix across two timestamps while another lists
  // every layer together. Only break near ties by track count: a short list
  // with lots of layers shouldn't displace a full set.
  const longest = Math.max(0, ...choices.map((c) => c.moments));
  return choices.sort((a, b) => {
    if (Math.min(a.moments, b.moments) >= longest - 1 && a.tracks !== b.tracks) return b.tracks - a.tracks;
    return b.moments - a.moments || b.likes - a.likes;
  });
}

export async function lookupYoutube(backend, videoId, signal) {
  const res = await fetch(`${backend}/setsearch/youtube?v=${encodeURIComponent(videoId)}`, { signal });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "youtube_unavailable");
  if (typeof data.title !== "string" || !Array.isArray(data.comments)) throw new Error("youtube_unavailable");
  return data;
}

// The YouTube IFrame Player API, loaded once for the page.
let api = null;
export function loadYouTubeApi() {
  if (window.YT && typeof window.YT.Player === "function") return Promise.resolve(window.YT);
  if (!api) {
    api = new Promise((resolve, reject) => {
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        if (typeof prev === "function") prev();
        resolve(window.YT);
      };
      const s = document.createElement("script");
      s.src = "https://www.youtube.com/iframe_api";
      s.async = true;
      s.onerror = () => {
        api = null;
        reject(new Error("The YouTube player didn't load"));
      };
      document.head.appendChild(s);
    });
  }
  return api;
}
