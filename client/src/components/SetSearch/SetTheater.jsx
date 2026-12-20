import React from "react";
import { makeStyles } from "@material-ui/core";

import { camelotColor } from "../../utils/harmonic";
import { keyChange } from "../../utils/setsearch/items";

const cx = (...names) => names.filter(Boolean).join(" ");
const GREEN = "#1ed760";
const mono = "ui-monospace, SFMono-Regular, Menlo, monospace";
const btn = {
  appearance: "none",
  font: "inherit",
  cursor: "pointer",
  display: "inline-flex",
  alignItems: "center",
  height: 32,
  padding: "0 14px",
  borderRadius: 999,
  fontSize: 13,
  fontWeight: 800,
  whiteSpace: "nowrap",
};

const useStyles = makeStyles((theme) => {
  const dark = theme.palette.type === "dark";
  const line = theme.palette.divider;
  const ink = theme.palette.text.primary;
  const muted = theme.palette.text.secondary;
  return {
    aside: { display: "grid", gap: 12, padding: "16px 16px 24px", borderLeft: `1px solid ${line}` },
    player: { borderRadius: 12 },
    controls: { display: "flex", flexWrap: "wrap", gap: 8 },
    btn: { ...btn, background: "transparent", color: ink, border: `1px solid ${line}`, "&:hover": { borderColor: muted } },
    upHead: { fontSize: 11, fontWeight: 800, letterSpacing: "0.2em", textTransform: "uppercase", color: muted, marginTop: 4 },
    card: {
      appearance: "none",
      font: "inherit",
      cursor: "pointer",
      textAlign: "left",
      display: "grid",
      gridTemplateColumns: "auto auto minmax(0, 1fr) auto",
      alignItems: "center",
      gap: 10,
      padding: "10px 12px",
      borderRadius: 10,
      border: `1px solid ${line}`,
      background: theme.palette.background.paper,
      color: ink,
      "&:hover": { borderColor: GREEN },
    },
    time: { fontFamily: mono, fontWeight: 800, color: dark ? "#3be07a" : "#15803d", fontVariantNumeric: "tabular-nums" },
    title: { fontWeight: 800, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
    meta: { fontSize: 12.5, color: muted, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
    key: { display: "inline-grid", placeItems: "center", minWidth: 38, height: 24, padding: "0 8px", borderRadius: 999, fontSize: 12, fontWeight: 800 },
    noKey: { color: muted, border: `1px solid ${line}` },
    rel: { fontSize: 11, fontWeight: 800, borderRadius: 999, padding: "1px 8px", border: "1px solid currentColor", whiteSpace: "nowrap" },
    relOk: { color: dark ? "#3be07a" : "#15803d" },
    relJump: { color: dark ? "#fbbf24" : "#b45309" },
    // Phones: the video and what's next, pinned with the toolbar.
    stage: { background: "#000" },
    stagePlayer: { maxHeight: "45vh" },
    strip: { display: "flex", alignItems: "center", gap: 8, padding: "8px 12px", background: "#191414", color: "#fff", minWidth: 0 },
    stripLabel: { fontSize: 10, fontWeight: 800, letterSpacing: "0.18em", color: "rgba(255,255,255,0.6)" },
    stripTime: { fontFamily: mono, fontWeight: 800, color: "#3be07a" },
    stripTitle: { flex: "1 1 auto", minWidth: 0, fontWeight: 800, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
    stripBtn: { ...btn, height: 30, padding: "0 12px", background: "transparent", color: "#fff", border: "1px solid rgba(255,255,255,0.3)" },
    stripRel: { color: "#3be07a" },
    stripJump: { color: "#fbbf24" },
    // Last, so a pressed Follow wins over both button styles.
    on: { background: GREEN, borderColor: GREEN, color: "#08210f", "&:hover": { borderColor: GREEN } },
  };
});

export function KeyChip({ code, className }) {
  const classes = useStyles();
  const c = camelotColor(code);
  if (!c) return <span className={cx(classes.key, classes.noKey, className)}>—</span>;
  return (
    <span className={cx(classes.key, className)} style={{ background: c.bg, color: c.text }}>
      {code}
    </span>
  );
}

function Change({ from, to, classes, okClass, jumpClass }) {
  const rel = keyChange(from, to);
  if (!rel) return null;
  return <span className={cx(classes.rel, rel.ok ? okClass : jumpClass)}>{rel.label}</span>;
}

// One moment coming up: its time, key, lead track and the key move into it.
function UpNextCard({ i, moments, leads, camelots, onSeek, classes }) {
  const lead = leads[i] || {};
  return (
    <button className={classes.card} onClick={() => onSeek(i)}>
      <span className={classes.time}>{moments[i].ts}</span>
      <KeyChip code={camelots[i]} />
      <span style={{ minWidth: 0 }}>
        <span className={classes.title} style={{ display: "block" }}>
          {lead.title}
        </span>
        <span className={classes.meta} style={{ display: "block" }}>
          {lead.artists}
          {lead.layers ? ` · +${lead.layers} w/` : ""}
        </span>
      </span>
      <Change from={camelots[i - 1]} to={camelots[i]} classes={classes} okClass={classes.relOk} jumpClass={classes.relJump} />
    </button>
  );
}

/** Wide screens: the video beside the list, with Follow and what's up next. */
export function TheaterAside({ player, hidden, follow, resume, onFollow, onHide, onShow, onResume, next, moments, leads, camelots, onSeek }) {
  const classes = useStyles();
  // Nothing may sit on the video: the SoundCloud analysis card moves left of
  // this column while it shows (styles/playlist.scss).
  React.useEffect(() => {
    document.body.classList.add("kt-theater-aside");
    return () => document.body.classList.remove("kt-theater-aside");
  }, []);
  return (
    <div className={classes.aside}>
      {!hidden && player}
      <div className={classes.controls}>
        {!hidden && onFollow && (
          <button className={cx(classes.btn, follow && classes.on)} aria-pressed={follow} onClick={onFollow}>
            Follow
          </button>
        )}
        <button className={classes.btn} onClick={hidden ? onShow : onHide}>
          {hidden ? "Show video" : "Hide video"}
        </button>
        {!hidden && resume && (
          <button className={classes.btn} onClick={onResume}>
            Resume video
          </button>
        )}
      </div>
      {next.length > 0 && (
        <>
          <div className={classes.upHead}>Up next</div>
          {next.map((i) => (
            <UpNextCard key={i} i={i} moments={moments} leads={leads} camelots={camelots} onSeek={onSeek} classes={classes} />
          ))}
        </>
      )}
    </div>
  );
}

/** Phones and narrow windows: the video on top, then the next moment. */
export function TheaterStage({ player, hidden, follow, resume, onFollow, onResume, next, moments, leads, camelots, onSeek }) {
  const classes = useStyles();
  const i = next[0];
  const lead = i != null ? leads[i] || {} : null;
  return (
    <div className={classes.stage}>
      {!hidden && player}
      <div className={classes.strip}>
        {lead ? (
          <>
            <span className={classes.stripLabel}>NEXT</span>
            <button className={classes.stripBtn} style={{ padding: "0 8px", border: 0 }} onClick={() => onSeek(i)} aria-label={`Play from ${moments[i].ts}`}>
              <span className={classes.stripTime}>{moments[i].ts}</span>
            </button>
            <KeyChip code={camelots[i]} />
            <span className={classes.stripTitle}>{lead.title}</span>
            <Change from={camelots[i - 1]} to={camelots[i]} classes={classes} okClass={classes.stripRel} jumpClass={classes.stripJump} />
          </>
        ) : (
          <span className={classes.stripTitle} />
        )}
        {!hidden && resume && (
          <button className={classes.stripBtn} onClick={onResume}>
            Resume
          </button>
        )}
        {!hidden && onFollow && (
          <button className={cx(classes.stripBtn, follow && classes.on)} aria-pressed={follow} onClick={onFollow}>
            Follow
          </button>
        )}
      </div>
    </div>
  );
}

export { useStyles as useTheaterStyles };
