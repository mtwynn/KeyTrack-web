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
