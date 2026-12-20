import React from "react";
import { makeStyles } from "@material-ui/core";

import { loadYouTubeApi, youtubeThumb } from "../../utils/setsearch/youtube";
import { savedPosition, savePosition, watchUrl } from "../../utils/setsearch/theater";

const ENDED = 0;
const PLAYING = 1;
const PAUSED = 2;
const BUFFERING = 3;

const useStyles = makeStyles((theme) => ({
  // 16:9 at any width; YouTube asks for at least 200px each way.
  frame: { position: "relative", width: "100%", aspectRatio: "16 / 9", minHeight: 200, background: "#000", overflow: "hidden" },
  holder: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, "& iframe": { display: "block", width: "100%", height: "100%", border: 0 } },
  failed: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    padding: 16,
    textAlign: "center",
    color: "#fff",
    fontWeight: 700,
    backgroundSize: "cover",
    backgroundPosition: "center",
    "&::before": { content: '""', position: "absolute", top: 0, right: 0, bottom: 0, left: 0, background: "rgba(0,0,0,0.62)" },
    "& > *": { position: "relative" },
  },
  watch: { color: "#fff", background: "#ff0000", borderRadius: 999, padding: "6px 14px", fontWeight: 800, textDecoration: "none" },
}));

/**
 * A set's YouTube video. Reports its time while it plays (`onTime`), when it
 * starts and stops (`onPlayingChange`), and if it can't play here (`onFailed`).
 * The ref seeks, plays and pauses it. Where it was left is kept on this device.
 */
const Theater = React.forwardRef(function Theater({ setId, videoId, onTime, onPlayingChange, onFailed, className }, ref) {
  const classes = useStyles();
  const holder = React.useRef(null);
  const player = React.useRef(null);
  const ready = React.useRef(false);
  // A seek asked for before the player was ready.
  const pending = React.useRef(null);
  const [failed, setFailed] = React.useState(false);
  const callbacks = React.useRef({});
  callbacks.current = { onTime, onPlayingChange, onFailed };
  // The player, once it's ready and until it's dropped.
  const usable = () => (ready.current ? player.current : null);

  React.useImperativeHandle(
    ref,
    () => ({
      seek(t) {
        const p = usable();
        if (p) {
          p.seekTo(t, true);
          p.playVideo();
        } else pending.current = t;
        // The list follows right away, without waiting for the video to play.
        if (callbacks.current.onTime) callbacks.current.onTime(t);
      },
      play() {
        const p = usable();
        if (p) p.playVideo();
      },
      pause() {
        const p = usable();
        if (p) p.pauseVideo();
      },
    }),
    []
  );

  React.useEffect(() => {
    let off = false;
    let timer = null;
    let lastSave = 0;
    const start = savedPosition(setId);
    const now = () => {
      const p = usable();
      return p ? p.getCurrentTime() || 0 : 0;
    };
    const report = (t) => callbacks.current.onTime && callbacks.current.onTime(t);
    const tick = () => {
      const t = now();
      report(t);
      if (Date.now() - lastSave > 5000) {
        lastSave = Date.now();
        savePosition(setId, t);
      }
    };
    const fail = () => {
      if (off) return;
      // The player is done for: drop it (its frame goes with the holder).
      clearInterval(timer);
      const p = player.current;
      player.current = null;
      ready.current = false;
      if (p && p.destroy) p.destroy();
      setFailed(true);
      if (callbacks.current.onFailed) callbacks.current.onFailed();
    };
    loadYouTubeApi()
      .then((YT) => {
        if (off || !holder.current) return;
        const el = document.createElement("div");
        holder.current.appendChild(el);
        player.current = new YT.Player(el, {
          videoId,
          width: "100%",
          height: "100%",
          playerVars: { playsinline: 1, rel: 0, start: Math.floor(start), origin: window.location.origin },
          events: {
            onReady: () => {
              // Not if it failed first.
              if (off || !player.current) return;
              ready.current = true;
              if (start > 0) report(start);
              if (pending.current != null) {
                const t = pending.current;
                pending.current = null;
                player.current.seekTo(t, true);
                player.current.playVideo();
              }
            },
            onStateChange: (e) => {
              if (off) return;
              if (e.data === PLAYING) {
                clearInterval(timer);
                timer = setInterval(tick, 500);
                tick();
                if (callbacks.current.onPlayingChange) callbacks.current.onPlayingChange(true);
              } else if (e.data === BUFFERING) {
                // After a seek, or scrubbing YouTube's bar while paused.
                tick();
              } else if (e.data === PAUSED || e.data === ENDED) {
                clearInterval(timer);
                timer = null;
                if (e.data === ENDED) savePosition(setId, 0);
                else tick();
                if (callbacks.current.onPlayingChange) callbacks.current.onPlayingChange(false);
              }
            },
            onError: fail,
          },
        });
      })
      .catch(fail);
    return () => {
      off = true;
      clearInterval(timer);
      const p = player.current;
      if (ready.current && p) savePosition(setId, p.getCurrentTime() || 0);
      ready.current = false;
      player.current = null;
      if (p && p.destroy) p.destroy();
    };
  }, [setId, videoId]);

  return (
    <div className={`${classes.frame} ${className || ""}`}>
      {/* Keyed apart: the holder's YouTube frame must leave with it. */}
      {failed ? (
        <div key="failed" className={classes.failed} style={{ backgroundImage: `url(${youtubeThumb(videoId)})` }}>
          <span>Can't play this video here</span>
          <a className={classes.watch} href={watchUrl(videoId, savedPosition(setId))} target="_blank" rel="noopener noreferrer">
            Watch on YouTube ↗
          </a>
        </div>
      ) : (
        <div key="holder" ref={holder} className={classes.holder} />
      )}
    </div>
  );
});

export default Theater;
