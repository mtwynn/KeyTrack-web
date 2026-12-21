import React from "react";
import { CircularProgress, Dialog, IconButton, makeStyles, useMediaQuery, useTheme } from "@material-ui/core";
import { ThemeProvider } from "@material-ui/core/styles";
import Close from "@material-ui/icons/Close";
import SwapHoriz from "@material-ui/icons/SwapHoriz";

import CombinedPlaylist from "../PLLibrary/CombinedPlaylist";
import { useScAnalysis } from "../SoundCloud/ScAnalysis";
import { camelotColor } from "../../utils/harmonic";
import { crateInputs, setFilterOf, withContext, keyChange, camelotOf } from "../../utils/setsearch/items";
import { countsOf } from "../../utils/setsearch/importer";
import { HERO_BLACK } from "../DiscoSearch/DiscoBits";
import { useSetSearch } from "./SetSearchContext";
import { momentAt, upNext, watchUrl } from "../../utils/setsearch/theater";
import KeyWheel from "./KeyWheel";
import Theater from "./Theater";
import { TheaterAside, TheaterStage, useTheaterStyles } from "./SetTheater";
import { DECK, DECK_THEME, savedSkin, saveSkin } from "./deck";
import FixDialog from "./FixDialog";

const cx = (...names) => names.filter(Boolean).join(" ");
const pill = {
  appearance: "none",
  font: "inherit",
  cursor: "pointer",
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
  height: 30,
  padding: "0 12px",
  borderRadius: 999,
  fontSize: 13,
  fontWeight: 700,
  whiteSpace: "nowrap",
  color: "#fff",
  "& i": { fontStyle: "normal", opacity: 0.75, fontVariantNumeric: "tabular-nums" },
};
const NO_FILTERS = { unique: false, check: false, notFound: false };
const TAG_CLASS = { "Live edit": "tagEdit", "ID remix": "tagId", ID: "tagId", Unreleased: "tagWarn", "Not found": "tagWarn", Check: "tagCheck", Matching: "tagMuted" };
const DECK_TAG = { tagEdit: "deckTagEdit", tagId: "deckTagId", tagWarn: "deckTagWarn", tagCheck: "deckTagCheck", tagMuted: "deckTagMuted" };
// Deck names key changes short, so a time and its change share a line.
const DECK_REL = { "Same key": "Same", Relative: "Rel", "Key jump": "Jump" };

const useStyles = makeStyles((theme) => {
  const dark = theme.palette.type === "dark";
  const phone = theme.breakpoints.down("xs");
  return {
    head: { background: HERO_BLACK, color: "#fff", padding: "10px 16px 14px", [phone]: { padding: "8px 12px 12px" } },
    status: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "6px 14px", fontSize: 13, color: "rgba(255,255,255,0.78)" },
    link: { color: "#fff", fontWeight: 700, textDecoration: "none", "&:hover": { textDecoration: "underline" } },
    resume: { ...pill, height: 26, background: "#1ed760", border: 0, color: "#08210f" },
    map: { display: "flex", gap: 2, height: 16, marginTop: 10, borderRadius: 4, overflow: "hidden" },
    seg: { display: "block", minWidth: 2, height: "100%" },
    chips: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, padding: "2px 16px 14px", [phone]: { padding: "4px 8px 10px" } },
    tog: { ...pill, background: "transparent", border: "1px solid rgba(255,255,255,0.3)", "&:hover": { background: "rgba(255,255,255,0.1)" } },
    togOn: { background: "#1ed760", borderColor: "#1ed760", color: "#08210f", "&:hover": { background: "#1ed760" } },
    time: { fontWeight: 800, fontVariantNumeric: "tabular-nums", fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" },
    // A time in a set with a video: plays the video from there.
    timeBtn: {
      appearance: "none",
      font: "inherit",
      cursor: "pointer",
      display: "inline-flex",
      alignItems: "center",
      height: 26,
      padding: "0 10px",
      borderRadius: 999,
      border: `1.5px solid ${dark ? "#3be07a" : "#15803d"}`,
      background: "transparent",
      color: dark ? "#3be07a" : "#15803d",
      // Its own size: on phones it sits in the title, which grows while playing.
      fontSize: "0.875rem",
      fontWeight: 800,
      fontVariantNumeric: "tabular-nums",
      fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
      whiteSpace: "nowrap",
      "&:hover": { background: "rgba(30,215,96,0.12)" },
    },
    timeNow: { background: "#1ed760", borderColor: "#1ed760", color: "#08210f", "&:hover": { background: "#1ed760" } },
    leadCol: { display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 6 },
    leadLine: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, marginBottom: 4, "& > span": { margin: 0 } },
    hideBtn: { ...pill, background: "transparent", border: "1px solid rgba(255,255,255,0.3)", marginRight: 4 },
    mapSeek: { cursor: "pointer" },
    rel: { display: "block", width: "fit-content", fontSize: 11, fontWeight: 800, borderRadius: 999, padding: "1px 8px", border: "1px solid currentColor", whiteSpace: "nowrap" },
    relOk: { color: dark ? "#3be07a" : "#15803d" },
    relJump: { color: dark ? "#fbbf24" : "#b45309" },
    with: { color: theme.palette.text.secondary, fontWeight: 600, marginRight: 6, paddingLeft: 14 },
    ctx: { fontSize: 13, color: theme.palette.text.secondary, marginTop: 2 },
    listed: { fontSize: 13, color: theme.palette.text.secondary, marginTop: 2, fontStyle: "italic" },
    tags: { display: "flex", flexWrap: "wrap", gap: 6, marginTop: 4 },
    tag: { fontSize: 11, fontWeight: 700, borderRadius: 999, padding: "1px 8px", border: "1px solid", whiteSpace: "nowrap" },
    // Check and Not found open Change track.
    tagBtn: { appearance: "none", fontFamily: "inherit", lineHeight: "inherit", cursor: "pointer", background: "transparent", "&:hover": { background: "rgba(127,127,127,0.14)" } },
    tagEdit: { color: "#7c3aed", borderColor: "rgba(124,58,237,0.45)" },
    tagId: { color: "#dc2626", borderColor: "rgba(220,38,38,0.45)" },
    tagWarn: { color: dark ? "#fbbf24" : "#b45309", borderColor: "rgba(245,158,11,0.5)" },
    tagCheck: { color: "#2563eb", borderColor: "rgba(37,99,235,0.45)" },
    tagMuted: { color: theme.palette.text.secondary, borderColor: theme.palette.divider },
    notes: { display: "flex", flexWrap: "wrap", gap: "2px 12px", marginTop: 6, fontSize: 11.5, fontWeight: 800, letterSpacing: "0.05em", color: dark ? "#fbbf24" : "#b45309" },
    loading: { display: "grid", placeItems: "center", minHeight: 240, position: "relative" },
    close: { position: "absolute", top: 8, right: 8 },
    // The Studio | Deck switch.
    skin: { display: "inline-flex", flex: "none", marginLeft: "auto", border: "1px solid rgba(255,255,255,0.3)", borderRadius: 999, overflow: "hidden" },
    skinBtn: { appearance: "none", font: "inherit", cursor: "pointer", height: 28, padding: "0 12px", border: 0, background: "transparent", color: "rgba(255,255,255,0.72)", fontSize: 13, fontWeight: 700 },
    skinOn: { background: "#1ed760", color: "#08210f" },
    // Deck skin: Set Search's own parts of the crate (styles/deck.scss restyles
    // the rest of it).
    deckHead: { background: DECK.panel, fontFamily: DECK.font },
    deckMap: { gap: 1, borderRadius: 2 },
    deckTog: { height: 26, padding: "0 10px", borderRadius: 4, borderColor: "#3a3e45", fontSize: 10.5, letterSpacing: "0.06em", textTransform: "uppercase" },
    deckTogOn: { background: DECK.now, borderColor: "#1e5c37", color: "#3be07a", "&:hover": { background: DECK.now } },
    deckSkin: { borderRadius: 4, borderColor: "#3a3e45" },
    deckSkinBtn: { height: 24, padding: "0 10px", fontSize: 10.5, letterSpacing: "0.06em", textTransform: "uppercase" },
    deckTime: { height: 20, padding: "0 6px", borderRadius: 3, border: `1px solid ${DECK.timeLine}`, color: DECK.green, fontSize: 12 },
    deckTimeNow: { background: DECK.green, borderColor: DECK.green, color: DECK.greenInk, "&:hover": { background: DECK.green } },
    deckLine: { display: "flex", alignItems: "center", gap: 6 },
    deckInline: { display: "inline-flex", alignItems: "center", gap: 6, marginRight: 8, verticalAlign: 1 },
    deckRel: { padding: "0 6px", fontSize: 9.5, letterSpacing: "0.04em", textTransform: "uppercase" },
    deckOk: { color: DECK.ok },
    deckJump: { color: DECK.jump },
    deckMuted: { color: DECK.muted },
    deckTag: { padding: "0 6px", borderRadius: 2, fontSize: 9.5, letterSpacing: "0.05em", textTransform: "uppercase" },
    deckTagEdit: { color: "#a78bfa", borderColor: "rgba(167,139,250,0.45)" },
    deckTagId: { color: "#f87171", borderColor: "rgba(248,113,113,0.45)" },
    deckTagWarn: { color: DECK.note, borderColor: "rgba(245,185,66,0.45)" },
    deckTagCheck: { color: "#60a5fa", borderColor: "rgba(96,165,250,0.45)" },
    deckTagMuted: { color: DECK.muted, borderColor: DECK.line },
    deckNotes: { fontSize: 10.5, color: DECK.note },
    deckHide: { height: 30, borderRadius: 4 },
  };
});

// Every moment's lead key, as far as it's known: Spotify's audio features or
// KeyTrack's own SoundCloud analysis.
function leadCamelots(entries, analysis) {
  const out = {};
  entries.forEach((e) => {
    if (e.layer !== "a" || !e.match || !e.match.track) return;
    const t = e.match.track;
    if (e.match.source === "soundcloud") {
      const a = analysis[t.urn || String(t.id)];
      out[e.moment] = a && a.camelot ? a.camelot : null;
    } else if (t.features) {
      out[e.moment] = camelotOf(t.features);
    }
  });
  return out;
}

// What each moment's lead is called, by whom, and how many tracks it's mixed
// with, for what's up next.
const shownTitle = (e) => {
  let t = e.listed || e.title || "";
  (e.flags.djOnly || []).forEach((d) => {
    t = t.replace(`(${d})`, "");
  });
  return t.replace(/\s{2,}/g, " ").trim();
};
function leadInfo(entries) {
  const out = {};
  entries.forEach((e) => {
    const o = out[e.moment] || (out[e.moment] = { layers: 0 });
    if (e.layer !== "a") o.layers += 1;
    else {
      o.title = shownTitle(e);
      o.artists = e.artists.join(", ") + (e.featured && e.featured.length ? ` ft. ${e.featured.join(", ")}` : "");
    }
  });
  return out;
}

// Follow: center a row in the part of the list that the sticky bars and the
// bottom player leave visible (its top, when it's taller than that).
function scrollToRow(row, bottomInset) {
  const pane = row.closest(".MuiDialog-paper");
  if (!pane || !pane.scrollBy) return;
  const box = pane.getBoundingClientRect();
  const bar = pane.querySelector(".kt-crate-filters");
  // Where the list starts once the bar is pinned, wherever it is now.
  const top = box.top + (bar ? (parseFloat(getComputedStyle(bar).top) || 0) + bar.offsetHeight : 0);
  const room = Math.min(box.bottom, window.innerHeight - (bottomInset || 0)) - top;
  const r = row.getBoundingClientRect();
  const to = r.height > room ? top + 8 : top + (room - r.height) / 2;
  pane.scrollBy({ top: r.top - to, behavior: "smooth" });
}

function SetMap({ moments, camelots, classes, now, onSeek, deck }) {
  const last = moments.length ? moments[moments.length - 1].t : null;
  const timed = moments.every((m) => m.t != null);
  // With a video, a click on the map plays it from that moment.
  const seek = (e) => {
    const i = Number(e.target.dataset.i);
    if (Number.isInteger(i)) onSeek(i);
  };
  return (
    <div className={cx(classes.map, onSeek && classes.mapSeek, deck && classes.deckMap)} aria-hidden="true" onClick={onSeek ? seek : undefined}>
      {moments.map((m, i) => {
        const next = i + 1 < moments.length ? moments[i + 1].t : (last || 0) + 120;
        const c = camelotColor(camelots[i]);
        const grow = timed ? Math.max(1, next - m.t) : 1;
        return (
          <i
            key={i}
            data-i={i}
            className={classes.seg}
            style={{ flex: `${grow} 1 0`, background: c ? c.bg : "rgba(255,255,255,0.16)", boxShadow: i === now ? "inset 0 0 0 2px #fff" : undefined }}
          />
        );
      })}
    </div>
  );
}

export default function SetCrate({ id, summary, onClose, token, userId, updatePlayer, onPlaySoundcloud, onAddToSet, onOpenSet, setCount, bottomInset, onPauseAppAudio, appAudioStarts }) {
  const classes = useStyles();
  const ss = useSetSearch();
  const { analysis } = useScAnalysis();
  const [data, setData] = React.useState(null);
  const [failed, setFailed] = React.useState(false);
  const [filters, setFilters] = React.useState(NO_FILTERS);
  const extraFilter = React.useMemo(() => setFilterOf(filters), [filters]);
  const clearFilters = React.useCallback(() => setFilters(NO_FILTERS), []);
  // The entry whose track is being changed (its order), or null.
  const [fixing, setFixing] = React.useState(null);

  // While its import runs, the crate shows the live entries; once it ends, the
  // saved result loads.
  const live = ss.running && ss.running.id === id ? ss.running : null;
  const isLive = !!live;
  const { loadData } = ss;
  React.useEffect(() => {
    if (isLive) return undefined;
    let off = false;
    loadData(id)
      .then((d) => !off && setData(d))
      .catch((e) => {
        console.error("Set Search: couldn't open the set", e);
        if (!off) setFailed(true);
      });
    return () => {
      off = true;
    };
  }, [id, isLive, loadData]);

  const entries = live ? live.entries : data && data.entries;
  const moments = live ? live.moments : data && data.moments;
  const inputs = React.useMemo(() => (entries ? crateInputs(entries, moments) : null), [entries, moments]);
  const counts = React.useMemo(() => (entries ? countsOf(entries) : null), [entries]);
  const camelots = React.useMemo(() => (entries ? leadCamelots(entries, analysis) : {}), [entries, analysis]);
  const leads = React.useMemo(() => (entries ? leadInfo(entries) : {}), [entries]);

  // The set's video, when it has one: a theater pinned beside the list, or on
  // top of it on portrait screens, whose times play it from there. A video on
  // top must stay 200px tall (YouTube's minimum), which on a landscape screen
  // would leave no room for the list.
  const theme = useTheme();
  // Studio or Deck: how set crates look on this device.
  const [skin, setSkinState] = React.useState(savedSkin);
  const deck = skin === "deck";
  const setSkin = React.useCallback((next) => {
    setSkinState(next);
    saveSkin(next);
  }, []);
  const nowTint = deck ? DECK.now : theme.palette.type === "dark" ? "rgba(30,215,96,0.16)" : "rgba(30,215,96,0.12)";
  const videoId = (summary.source && summary.source.videoId) || null;
  const theaterOn = !!videoId;
  const timed = !!(moments && moments.some((m) => m.t != null));
  const wide = useMediaQuery("(min-width:1100px), (min-width:660px) and (orientation:landscape)", { noSsr: true });
  // The Studio | Deck switch fits beside the set's filter chips from 600px up;
  // on phones it goes in the set's status line, which scrolls away.
  const switchInBar = useMediaQuery(theme.breakpoints.up("sm"), { noSsr: true });
  const tc = useTheaterStyles();
  const theaterRef = React.useRef(null);
  const [now, setNow] = React.useState(-1);
  const [follow, setFollow] = React.useState(true);
  const [hidden, setHidden] = React.useState(false);
  const [resume, setResume] = React.useState(false);
  const [videoFailed, setVideoFailed] = React.useState(false);
  const nowRef = React.useRef(-1);
  const playingRef = React.useRef(false);
  const hiddenRef = React.useRef(hidden);
  hiddenRef.current = hidden;
  const queuedSeek = React.useRef(null);
  const momentsRef = React.useRef(moments);
  momentsRef.current = moments;

  const onTime = React.useCallback((t) => {
    const i = momentAt(momentsRef.current, t);
    if (i !== nowRef.current) {
      nowRef.current = i;
      setNow(i);
    }
  }, []);
  const onPlayingChange = React.useCallback(
    (playing) => {
      playingRef.current = playing;
      if (!playing) return;
      // One sound at a time: the video silences KeyTrack's players.
      setResume(false);
      if (onPauseAppAudio) onPauseAppAudio();
    },
    [onPauseAppAudio]
  );
  const onVideoFailed = React.useCallback(() => setVideoFailed(true), []);

  // Play the video from a moment (on YouTube, when it can't play here).
  const seekMoment = React.useCallback(
    (i) => {
      const m = momentsRef.current && momentsRef.current[i];
      if (!m || m.t == null) return;
      setFollow(true);
      if (videoFailed) window.open(watchUrl(videoId, m.t), "_blank", "noopener,noreferrer");
      else if (hiddenRef.current) {
        queuedSeek.current = m.t;
        setHidden(false);
      } else if (theaterRef.current) theaterRef.current.seek(m.t);
    },
    [videoFailed, videoId]
  );
  React.useEffect(() => {
    if (hidden || queuedSeek.current == null || !theaterRef.current) return;
    theaterRef.current.seek(queuedSeek.current);
    queuedSeek.current = null;
  }, [hidden]);

  // A track starting pauses the video; Resume video picks it back up.
  const pauseVideo = React.useCallback(() => {
    if (!playingRef.current || !theaterRef.current) return;
    theaterRef.current.pause();
    setResume(true);
  }, []);
  const playSpotify = React.useCallback(
    (uris, isPlaying) => {
      pauseVideo();
      updatePlayer(uris, isPlaying);
    },
    [pauseVideo, updatePlayer]
  );
  const playSoundcloud = React.useCallback(
    (track) => {
      pauseVideo();
      onPlaySoundcloud(track);
    },
    [pauseVideo, onPlaySoundcloud]
  );
  const audioStarts = React.useRef(appAudioStarts);
  React.useEffect(() => {
    if (appAudioStarts === audioStarts.current) return;
    audioStarts.current = appAudioStarts;
    pauseVideo();
  }, [appAudioStarts, pauseVideo]);

  const hideVideo = React.useCallback(() => {
    playingRef.current = false;
    setResume(false);
    setHidden(true);
  }, []);
  const showVideo = React.useCallback(() => setHidden(false), []);
  const resumeVideo = React.useCallback(() => theaterRef.current && theaterRef.current.play(), []);
  const toggleFollow = React.useCallback(() => setFollow((f) => !f), []);

  // Follow keeps the moment playing in view, until the list is scrolled by hand.
  const followKeys = React.useMemo(() => {
    const out = {};
    (entries || []).forEach((e) => {
      const keys = out[e.moment] || (out[e.moment] = []);
      if (e.layer === "a") keys.unshift(`e${e.order}`, `c${e.order}`);
      else keys.push(`e${e.order}`);
    });
    return out;
  }, [entries]);
  React.useEffect(() => {
    if (!theaterOn || !follow || now < 0) return;
    const row = (followKeys[now] || []).map((k) => document.querySelector(`[data-rowkey="${k}"]`)).find(Boolean);
    if (row) scrollToRow(row, bottomInset);
  }, [theaterOn, follow, now, followKeys, bottomInset]);
  React.useEffect(() => {
    if (!theaterOn || !follow) return undefined;
    const stop = (e) => {
      const el = e.target;
      const pane = el && el.closest && el.closest(".MuiDialog-paper");
      if (!pane || !pane.querySelector(".kt-crate-filters")) return;
      // Scrolling what's up next isn't scrolling the list (unless the aside
      // has nothing to scroll, and the list moves instead).
      const aside = el.closest("aside");
      if (aside && aside.scrollHeight > aside.clientHeight + 1) return;
      setFollow(false);
    };
    document.addEventListener("wheel", stop, { passive: true, capture: true });
    document.addEventListener("touchmove", stop, { passive: true, capture: true });
    return () => {
      document.removeEventListener("wheel", stop, { capture: true });
      document.removeEventListener("touchmove", stop, { capture: true });
    };
  }, [theaterOn, follow]);
  const next = React.useMemo(() => (moments && timed ? upNext(moments, now) : []), [moments, timed, now]);

  const rowAdornment = React.useCallback(
    (item, ctx) => {
      const s = item.__set;
      if (!s) return null;
      // In set order, rows group under their moment's lead (a filter keeps the
      // lead along, dimmed). Key changes, notes and bands describe neighbors in
      // the set, so they show only while nothing is filtered out.
      const grouped = !!ctx && ctx.sortBy === "set";
      const whole = grouped && !ctx.filtered;
      // Without a Time column (phones), the time goes above the title.
      const inline = !ctx || !ctx.leadCell;
      const isNow = theaterOn && now >= 0 && s.moment === now;
      // Change track: any row, once the set is done matching.
      const openFix = (e) => {
        e.stopPropagation();
        setFixing(s.order);
      };
      const time = !s.ts ? null : theaterOn && s.t != null ? (
        <button
          className={cx(classes.timeBtn, isNow && classes.timeNow, deck && classes.deckTime, deck && isNow && classes.deckTimeNow)}
          aria-label={`Play the video from ${s.ts}`}
          onClick={(e) => {
            e.stopPropagation();
            seekMoment(s.moment);
          }}
        >
          ▶ {s.ts}
        </button>
      ) : (
        <span className={classes.time}>{s.ts}</span>
      );
      let change = null;
      if (whole && s.lead && s.prevLeadId && ctx.getKey) {
        const rel = keyChange(camelotOf(ctx.getKey(s.prevLeadId)), camelotOf(ctx.getKey(item.track.id)));
        if (rel) {
          const tone = deck ? (rel.ok ? classes.deckOk : classes.deckJump) : rel.ok ? classes.relOk : classes.relJump;
          change = <span className={cx(classes.rel, deck && classes.deckRel, tone)}>{deck ? DECK_REL[rel.label] || rel.label : rel.label}</span>;
        }
      }
      const below = (
        <>
          {!grouped && !s.lead && <div className={cx(classes.ctx, deck && classes.deckMuted)}>w/ {s.leadTitle}</div>}
          {/* What the DJ played, when it isn't the release that plays here. */}
          {(s.status === "check" || s.tags.includes("Live edit")) && s.listed !== item.track.name && (
            <div className={cx(classes.listed, deck && classes.deckMuted)}>{s.listed}</div>
          )}
          {s.tags.length > 0 && (
            <div className={classes.tags}>
              {s.tags.map((t) => {
                const tagClass = cx(classes.tag, classes[TAG_CLASS[t]], deck && classes.deckTag, deck && classes[DECK_TAG[TAG_CLASS[t]]]);
                return !isLive && (t === "Check" || t === "Not found") ? (
                  <button key={t} className={cx(tagClass, classes.tagBtn)} aria-haspopup="dialog" onClick={openFix}>
                    {t}
                  </button>
                ) : (
                  <span key={t} className={tagClass}>
                    {t}
                  </span>
                );
              })}
            </div>
          )}
          {whole && s.notes.length > 0 && (
            <div className={cx(classes.notes, deck && classes.deckNotes)}>
              {s.notes.map((n) => (
                <span key={n}>★ {n}</span>
              ))}
            </div>
          )}
        </>
      );
      const band = whole && s.moment % 2 === 1 ? { background: deck ? DECK.band : "rgba(127,127,127,0.06)" } : undefined;
      // The moment playing: its key on the wheel, with the move to the next.
      const wheel =
        isNow && s.lead && grouped && ctx.getKey ? (
          <KeyWheel
            code={camelotOf(ctx.getKey(item.track.id))}
            next={s.nextLeadId ? camelotOf(ctx.getKey(s.nextLeadId)) : null}
            size={inline ? (deck ? 52 : 60) : deck ? 68 : 84}
            ink={deck ? DECK.ink : undefined}
            panel={deck ? DECK.bg : undefined}
          />
        ) : null;
      // Deck keeps a moment's time and key change on one line.
      const marks = grouped ? (s.lead && (time || change) ? deck ? <>{time}{change}</> : <>{change}{time}</> : null) : time;
      const nowStyle = isNow ? { background: nowTint } : null;
      return {
        lead:
          inline || !marks ? null : (
            <div className={classes.leadCol}>
              {deck ? <span className={classes.deckLine}>{marks}</span> : marks}
              {wheel}
            </div>
          ),
        // Phones: the wheel goes at the end of the cover art's line.
        corner: inline ? wheel : null,
        before: (
          <>
            {/* Deck keeps the time on the title's line. */}
            {inline && marks && <span className={deck ? classes.deckInline : classes.leadLine}>{marks}</span>}
            {grouped && !s.lead && <span className={cx(classes.with, deck && classes.deckMuted)}>w/</span>}
          </>
        ),
        below,
        action: isLive ? null : (
          <IconButton size="small" aria-label="Change track" title="Change track" aria-haspopup="dialog" onClick={openFix}>
            <SwapHoriz fontSize="small" />
          </IconButton>
        ),
        rowStyle: item.__context ? { ...nowStyle, opacity: 0.45 } : nowStyle || band,
        leadStyle: { whiteSpace: "nowrap", verticalAlign: "top", ...(isNow && s.lead ? { boxShadow: "inset 4px 0 0 #1ed760" } : null) },
        titleStyle: isNow && s.lead && grouped ? { fontSize: deck ? 15 : "1.15rem" } : undefined,
      };
    },
    [classes, theaterOn, now, seekMoment, nowTint, deck, isLive]
  );

  if (!inputs) {
    return (
      <Dialog open onClose={onClose} fullWidth maxWidth="xs">
        <div className={classes.loading}>
          <IconButton className={classes.close} onClick={onClose} aria-label="close">
            <Close />
          </IconButton>
          {failed ? "Couldn't open this set" : <CircularProgress style={{ color: "#1ED760" }} />}
        </div>
      </Dialog>
    );
  }

  const source = summary.source || {};
  const paused = !live && (summary.status === "paused" || summary.status === "matching");
  const skinButton = (value, label) => (
    <button
      className={cx(classes.skinBtn, skin === value && classes.skinOn, deck && classes.deckSkinBtn)}
      aria-pressed={skin === value}
      onClick={() => setSkin(value)}
    >
      {label}
    </button>
  );
  const skinSwitch = (
    <div className={cx(classes.skin, deck && classes.deckSkin)} role="group" aria-label="Look">
      {skinButton("studio", "Studio")}
      {skinButton("deck", "Deck")}
    </div>
  );
  const header = (
    <div className={cx(classes.head, deck && classes.deckHead)}>
      <div className={classes.status}>
        {source.url && (
          <a className={classes.link} href={source.url} target="_blank" rel="noopener noreferrer">
            YouTube ↗
          </a>
        )}
        <span>
          {counts.matched} matched
          {counts.check ? ` · ${counts.check} to check` : ""}
          {counts.notFound ? ` · ${counts.notFound} not found` : ""}
          {counts.ids ? ` · ${counts.ids} ID` : ""}
        </span>
        {live && <span>Matching {live.total ? `${live.done} / ${live.total}` : "…"}</span>}
        {paused && (
          <>
            <span>{summary.quota ? "Paused: Spotify limit reached" : "Paused"}</span>
            <button className={classes.resume} onClick={() => ss.resume(id)} disabled={!!ss.running}>
              Resume
            </button>
          </>
        )}
        {!switchInBar && skinSwitch}
      </div>
      <SetMap moments={moments} camelots={camelots} classes={classes} now={theaterOn ? now : -1} onSeek={theaterOn && timed ? seekMoment : undefined} deck={deck} />
    </div>
  );

  const toggle = (k) => setFilters((f) => ({ ...f, [k]: !f[k] }));
  const chip = (k, label, n) => (
    <button
      className={cx(classes.tog, filters[k] && classes.togOn, deck && classes.deckTog, deck && filters[k] && classes.deckTogOn)}
      aria-pressed={filters[k]}
      onClick={() => toggle(k)}
    >
      {label}
      {n != null && <i>{n}</i>}
    </button>
  );
  const toolbarExtra = (
    <div className={classes.chips} role="toolbar" aria-label="Set filters">
      {chip("unique", "Unique")}
      {chip("check", "Check", counts.check)}
      {chip("notFound", "Not found", counts.notFound)}
      {switchInBar && skinSwitch}
    </div>
  );

  // Change track saves the fix (on every play of the track), then shows it.
  const fixEntry = fixing != null && !isLive ? entries.find((e) => e.order === fixing) || null : null;
  const saveFix = async (choice) => {
    const next = await ss.fixMatch(id, { moments, entries }, fixEntry.order, choice);
    setData((d) => ({ ...d, entries: next }));
  };
  const playChoice = (c) => (c.source === "spotify" ? playSpotify([c.track.uri], true) : playSoundcloud(c.track));
  const fixDialog = fixEntry && (
    <FixDialog
      key={fixEntry.order}
      entry={fixEntry}
      ts={(moments[fixEntry.moment] || {}).ts || null}
      scConnected={!!ss.scConnected}
      onResolve={ss.resolveLink}
      onFix={saveFix}
      onPlay={playChoice}
      onClose={() => setFixing(null)}
    />
  );

  const player = theaterOn ? (
    <Theater
      ref={theaterRef}
      setId={id}
      videoId={videoId}
      onTime={onTime}
      onPlayingChange={onPlayingChange}
      onFailed={onVideoFailed}
      className={cx(wide ? tc.player : tc.stagePlayer, deck && wide && tc.deckPlayer)}
    />
  ) : null;
  const theater = {
    player,
    hidden,
    follow,
    resume,
    onFollow: timed ? toggleFollow : null,
    onHide: hideVideo,
    onShow: showVideo,
    onResume: resumeVideo,
    next,
    moments,
    leads,
    camelots,
    onSeek: seekMoment,
    deck,
  };

  return (
    <>
      <CombinedPlaylist
        open
        onClose={onClose}
        title={summary.title}
        spotifyItems={inputs.spotifyItems}
        spotifyFeatures={inputs.spotifyFeatures}
        scTracks={inputs.scTracks}
        extraItems={inputs.extraItems}
        setOrder
        leadColumn="Time"
        withContext={withContext}
        extraFilter={extraFilter}
        onClearFilters={clearFilters}
        initialSort={{ by: "set", dir: "asc" }}
        headerContent={header}
        toolbarExtra={toolbarExtra}
        rowAdornment={rowAdornment}
        token={token}
        userId={userId}
        updatePlayer={playSpotify}
        onPlaySoundcloud={playSoundcloud}
        onAddToSet={onAddToSet}
        onOpenSet={onOpenSet}
        setCount={setCount}
        bottomInset={bottomInset}
        paginate={false}
        skin={skin}
        aside={theaterOn && wide ? <TheaterAside {...theater} /> : null}
        stage={theaterOn && !wide ? <TheaterStage {...theater} /> : null}
        titleExtra={
          theaterOn && !wide ? (
            <button className={cx(classes.hideBtn, deck && classes.deckHide)} onClick={hidden ? showVideo : hideVideo}>
              {hidden ? "Show video" : "Hide video"}
            </button>
          ) : null
        }
      />
      {deck && fixDialog ? <ThemeProvider theme={DECK_THEME}>{fixDialog}</ThemeProvider> : fixDialog}
    </>
  );
}
