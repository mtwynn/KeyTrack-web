import React from "react";
import { CircularProgress, Dialog, IconButton, makeStyles } from "@material-ui/core";
import Close from "@material-ui/icons/Close";

import CombinedPlaylist from "../PLLibrary/CombinedPlaylist";
import { useScAnalysis } from "../SoundCloud/ScAnalysis";
import { camelotColor } from "../../utils/harmonic";
import { crateInputs, setFilterOf, withContext, keyChange, camelotOf } from "../../utils/setsearch/items";
import { countsOf } from "../../utils/setsearch/importer";
import { HERO_BLACK } from "../DiscoSearch/DiscoBits";
import { useSetSearch } from "./SetSearchContext";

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
    leadLine: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, marginBottom: 4, "& > span": { marginTop: 0 } },
    rel: { display: "block", width: "fit-content", marginTop: 6, fontSize: 11, fontWeight: 800, borderRadius: 999, padding: "1px 8px", border: "1px solid currentColor", whiteSpace: "nowrap" },
    relOk: { color: dark ? "#3be07a" : "#15803d" },
    relJump: { color: dark ? "#fbbf24" : "#b45309" },
    with: { color: theme.palette.text.secondary, fontWeight: 600, marginRight: 6, paddingLeft: 14 },
    ctx: { fontSize: 13, color: theme.palette.text.secondary, marginTop: 2 },
    listed: { fontSize: 13, color: theme.palette.text.secondary, marginTop: 2, fontStyle: "italic" },
    tags: { display: "flex", flexWrap: "wrap", gap: 6, marginTop: 4 },
    tag: { fontSize: 11, fontWeight: 700, borderRadius: 999, padding: "1px 8px", border: "1px solid", whiteSpace: "nowrap" },
    tagEdit: { color: "#7c3aed", borderColor: "rgba(124,58,237,0.45)" },
    tagId: { color: "#dc2626", borderColor: "rgba(220,38,38,0.45)" },
    tagWarn: { color: dark ? "#fbbf24" : "#b45309", borderColor: "rgba(245,158,11,0.5)" },
    tagCheck: { color: "#2563eb", borderColor: "rgba(37,99,235,0.45)" },
    tagMuted: { color: theme.palette.text.secondary, borderColor: theme.palette.divider },
    notes: { display: "flex", flexWrap: "wrap", gap: "2px 12px", marginTop: 6, fontSize: 11.5, fontWeight: 800, letterSpacing: "0.05em", color: dark ? "#fbbf24" : "#b45309" },
    loading: { display: "grid", placeItems: "center", minHeight: 240, position: "relative" },
    close: { position: "absolute", top: 8, right: 8 },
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

function SetMap({ moments, camelots, classes }) {
  const last = moments.length ? moments[moments.length - 1].t : null;
  const timed = moments.every((m) => m.t != null);
  return (
    <div className={classes.map} aria-hidden="true">
      {moments.map((m, i) => {
        const next = i + 1 < moments.length ? moments[i + 1].t : (last || 0) + 120;
        const c = camelotColor(camelots[i]);
        const grow = timed ? Math.max(1, next - m.t) : 1;
        return <i key={i} className={classes.seg} style={{ flex: `${grow} 1 0`, background: c ? c.bg : "rgba(255,255,255,0.16)" }} />;
      })}
    </div>
  );
}

export default function SetCrate({ id, summary, onClose, token, userId, updatePlayer, onPlaySoundcloud, onAddToSet, onOpenSet, setCount, bottomInset }) {
  const classes = useStyles();
  const ss = useSetSearch();
  const { analysis } = useScAnalysis();
  const [data, setData] = React.useState(null);
  const [failed, setFailed] = React.useState(false);
  const [filters, setFilters] = React.useState(NO_FILTERS);
  const extraFilter = React.useMemo(() => setFilterOf(filters), [filters]);
  const clearFilters = React.useCallback(() => setFilters(NO_FILTERS), []);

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
      const time = s.ts ? <span className={classes.time}>{s.ts}</span> : null;
      let change = null;
      if (whole && s.lead && s.prevLeadId && ctx.getKey) {
        const rel = keyChange(camelotOf(ctx.getKey(s.prevLeadId)), camelotOf(ctx.getKey(item.track.id)));
        if (rel) change = <span className={cx(classes.rel, rel.ok ? classes.relOk : classes.relJump)}>{rel.label}</span>;
      }
      const below = (
        <>
          {!grouped && !s.lead && <div className={classes.ctx}>w/ {s.leadTitle}</div>}
          {/* What the DJ played, when it isn't the release that plays here. */}
          {(s.status === "check" || s.tags.includes("Live edit")) && s.listed !== item.track.name && <div className={classes.listed}>{s.listed}</div>}
          {s.tags.length > 0 && (
            <div className={classes.tags}>
              {s.tags.map((t) => (
                <span key={t} className={cx(classes.tag, classes[TAG_CLASS[t]])}>
                  {t}
                </span>
              ))}
            </div>
          )}
          {whole && s.notes.length > 0 && (
            <div className={classes.notes}>
              {s.notes.map((n) => (
                <span key={n}>★ {n}</span>
              ))}
            </div>
          )}
        </>
      );
      const band = whole && s.moment % 2 === 1 ? { background: "rgba(127,127,127,0.06)" } : undefined;
      const lead = grouped ? (s.lead && (time || change) ? <>{time}{change}</> : null) : time;
      return {
        lead: inline ? null : lead,
        before: (
          <>
            {inline && lead && <span className={classes.leadLine}>{lead}</span>}
            {grouped && !s.lead && <span className={classes.with}>w/</span>}
          </>
        ),
        below,
        rowStyle: item.__context ? { opacity: 0.45 } : band,
        leadStyle: { whiteSpace: "nowrap", verticalAlign: "top" },
      };
    },
    [classes]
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
  const header = (
    <div className={classes.head}>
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
      </div>
      <SetMap moments={moments} camelots={camelots} classes={classes} />
    </div>
  );

  const toggle = (k) => setFilters((f) => ({ ...f, [k]: !f[k] }));
  const chip = (k, label, n) => (
    <button className={cx(classes.tog, filters[k] && classes.togOn)} aria-pressed={filters[k]} onClick={() => toggle(k)}>
      {label}
      {n != null && <i>{n}</i>}
    </button>
  );
  const toolbarExtra = (
    <div className={classes.chips} role="toolbar" aria-label="Set filters">
      {chip("unique", "Unique")}
      {chip("check", "Check", counts.check)}
      {chip("notFound", "Not found", counts.notFound)}
    </div>
  );

  return (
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
      updatePlayer={updatePlayer}
      onPlaySoundcloud={onPlaySoundcloud}
      onAddToSet={onAddToSet}
      onOpenSet={onOpenSet}
      setCount={setCount}
      bottomInset={bottomInset}
    />
  );
}
