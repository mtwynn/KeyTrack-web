// DiscoSearch: every artist in your playlists, the newest releases from your
// favorites, links to review, and a genre-by-genre artist browser.

import React from "react";
import { CircularProgress, LinearProgress, makeStyles, useMediaQuery, useTheme } from "@material-ui/core";
import {
  CheckBox,
  CheckBoxOutlineBlank,
  ChevronRight,
  ExpandMore,
  Link as LinkIcon,
  PlaylistPlay,
  Search,
  Star,
  Visibility,
} from "@material-ui/icons";

import { useDisco } from "./DiscoContext";
import {
  ArtistAvatar,
  BrandMark,
  Cover,
  HERO_BLACK,
  KeyChip,
  LinkGlyphs,
  NewBadge,
  SC_ORANGE,
  VersionChip,
  camelotOf,
  genreColor,
  tokens,
} from "./DiscoBits";
import { SORTS, compactCount, filterArtists, groupByGenre, shortDate, weekBucket } from "../../utils/disco/artistModel";
import { evidenceLabels } from "../../utils/disco/linking";
import { useScAnalysis } from "../SoundCloud/ScAnalysis";

const CARD_MIN = 280;
const CARD_GAP = 8;

const btnReset = {
  font: "inherit",
  color: "inherit",
  background: "none",
  border: 0,
  padding: 0,
  margin: 0,
  cursor: "pointer",
  textAlign: "left",
};

const useStyles = makeStyles((theme) => {
  const t = tokens(theme);
  const focus = { "&:focus-visible": { outline: `2px solid ${t.green}`, outlineOffset: 2 } };
  return {
    root: { display: "grid", gap: 34, minWidth: 0, textAlign: "left", "@media (max-width: 700px)": { gap: 28 } },
    btn: {
      ...btnReset,
      ...focus,
      display: "inline-flex",
      alignItems: "center",
      gap: 6,
      height: 36,
      padding: "0 14px",
      borderRadius: 10,
      border: `1px solid ${t.line}`,
      background: t.paper,
      fontWeight: 600,
      whiteSpace: "nowrap",
      "&:hover": { background: t.hover },
      "& svg": { fontSize: 18 },
    },
    btnSm: { height: 30, padding: "0 10px", fontSize: 13, borderRadius: 8 },
    btnPrimary: {
      background: t.green,
      borderColor: t.green,
      color: t.onGreen,
      "&:hover": { background: t.greenD },
    },
    btnSc: {
      background: SC_ORANGE,
      borderColor: SC_ORANGE,
      color: "#fff",
      "&:hover": { background: "#e64d00" },
    },
    btnGhost: { borderColor: "transparent", background: "transparent" },

    // Hero
    hero: {
      display: "grid",
      gridTemplateColumns: "300px minmax(0, 1fr)",
      gap: 28,
      alignItems: "center",
      padding: 22,
      borderRadius: 20,
      background: HERO_BLACK,
      color: "#fff",
      "@media (max-width: 860px)": { gridTemplateColumns: "1fr", gap: 16, padding: 16 },
    },
    heroCover: {
      width: 300,
      height: 300,
      borderRadius: 12,
      overflow: "hidden",
      boxShadow: "0 14px 34px rgba(0,0,0,0.5)",
      "@media (max-width: 860px)": { width: "100%", height: "auto", aspectRatio: "1 / 1", maxWidth: 340 },
    },
    kick: { display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", marginBottom: 10 },
    when: { display: "inline-flex", alignItems: "center", gap: 6, color: "rgba(255,255,255,0.65)", fontSize: 13 },
    heroTitle: {
      margin: 0,
      fontSize: 40,
      lineHeight: 1.05,
      letterSpacing: "-0.02em",
      fontWeight: 800,
      overflowWrap: "anywhere",
      "@media (max-width: 860px)": { fontSize: 30 },
    },
    who: {
      ...btnReset,
      ...focus,
      display: "inline-flex",
      alignItems: "center",
      gap: 10,
      margin: "12px 0 16px",
      fontSize: 16,
      color: "rgba(255,255,255,0.85)",
      borderRadius: 20,
      padding: "2px 10px 2px 2px",
      "&:hover": { background: "rgba(255,255,255,0.08)", color: "#fff" },
    },
    facts: {
      display: "flex",
      flexWrap: "wrap",
      gap: 18,
      marginBottom: 18,
      color: "rgba(255,255,255,0.7)",
      fontSize: 13,
      "& b": { display: "block", color: "#fff", fontSize: 20, fontVariantNumeric: "tabular-nums", marginTop: 2 },
    },
    btns: { display: "flex", flexWrap: "wrap", gap: 8 },
    heroGhost: {
      color: "#fff",
      background: "transparent",
      borderColor: "rgba(255,255,255,0.3)",
      "&:hover": { background: "rgba(255,255,255,0.08)" },
    },

    // Timeline + side panels
    tl: {
      display: "grid",
      gridTemplateColumns: "minmax(0, 1.55fr) minmax(290px, 1fr)",
      gap: 28,
      alignItems: "start",
      "@media (max-width: 1100px)": { gridTemplateColumns: "1fr" },
    },
    tlSolo: { gridTemplateColumns: "1fr" },
    side: {
      display: "grid",
      gap: 22,
      position: "sticky",
      top: 16,
      minWidth: 0,
      "@media (max-width: 1100px)": { position: "static", gridTemplateColumns: "1fr 1fr" },
      "@media (max-width: 700px)": { gridTemplateColumns: "1fr" },
    },
    sideSolo: {
      position: "static",
      gridTemplateColumns: "1fr 1fr",
      "@media (max-width: 700px)": { gridTemplateColumns: "1fr" },
    },
    card: { background: t.paper, border: `1px solid ${t.line}`, borderRadius: 14, padding: 16, minWidth: 0 },
    h: { display: "flex", alignItems: "center", gap: 10, marginBottom: 12, flexWrap: "wrap" },
    h2: { margin: 0, fontSize: 20, fontWeight: 800, letterSpacing: "-0.01em" },
    cardH2: { fontSize: 17 },
    grow: { flex: 1 },
    count: {
      minWidth: 24,
      height: 22,
      borderRadius: 11,
      padding: "0 7px",
      background: t.green,
      color: t.onGreen,
      fontWeight: 800,
      fontSize: 12,
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
    },
    countSc: { background: SC_ORANGE, color: "#fff" },
    countMute: { background: t.paper2, color: t.muted },
    textLink: {
      ...btnReset,
      ...focus,
      fontWeight: 700,
      color: t.greenInk,
      height: 32,
      padding: "0 10px",
      borderRadius: 8,
      display: "inline-flex",
      alignItems: "center",
      gap: 4,
      whiteSpace: "nowrap",
      "&:hover": { background: t.hover },
    },
    tlGroup: { marginBottom: 18 },
    tlGh: {
      fontSize: 12.5,
      fontWeight: 800,
      letterSpacing: "0.06em",
      textTransform: "uppercase",
      color: t.muted,
      margin: "0 0 8px 72px",
      "@media (max-width: 700px)": { marginLeft: 58 },
    },
    tlItem: {
      display: "grid",
      gridTemplateColumns: "56px 16px minmax(0, 1fr)",
      gap: "0 10px",
      alignItems: "stretch",
      "@media (max-width: 700px)": { gridTemplateColumns: "44px 14px minmax(0, 1fr)", gap: "0 8px" },
    },
    tlDate: {
      textAlign: "right",
      fontSize: 12.5,
      color: t.muted,
      paddingTop: 18,
      fontVariantNumeric: "tabular-nums",
      whiteSpace: "nowrap",
      "@media (max-width: 700px)": { fontSize: 11.5 },
    },
    tlRail: {
      position: "relative",
      "&::before": { content: '""', position: "absolute", left: 7, top: 0, bottom: 0, width: 2, background: t.line },
      "&::after": {
        content: '""',
        position: "absolute",
        left: 2,
        top: 22,
        width: 12,
        height: 12,
        borderRadius: "50%",
        background: t.green,
        boxShadow: `0 0 0 3px ${t.bg}`,
      },
    },
    relRow: {
      ...btnReset,
      ...focus,
      display: "grid",
      gridTemplateColumns: "48px minmax(0, 1fr) auto",
      gap: 12,
      alignItems: "center",
      padding: "8px 10px",
      borderRadius: 10,
      margin: "4px 0",
      background: t.paper,
      border: `1px solid ${t.line2}`,
      width: "100%",
      "&:hover": { borderColor: t.line, boxShadow: t.sh1 },
      "& b": { fontSize: 14.5 },
      "& small": {
        display: "block",
        color: t.muted,
        fontSize: 12.5,
        whiteSpace: "nowrap",
        overflow: "hidden",
        textOverflow: "ellipsis",
      },
    },
    relKey: { display: "flex", alignItems: "center", gap: 6, color: t.muted, fontSize: 13 },
    spin: { color: SC_ORANGE },

    mini: {
      display: "flex",
      flexDirection: "column",
      gap: 12,
      padding: "10px 0",
      minWidth: 0,
      "& + &": { borderTop: `1px solid ${t.line2}` },
    },
    pair: { display: "flex", alignItems: "center", gap: 8, color: t.muted },
    miniName: { fontSize: 15, fontWeight: 700 },
    handle: { color: t.scInk, fontWeight: 600, fontSize: 13 },
    miniMeta: { fontSize: 12.5, color: t.muted, marginTop: 2 },
    miniAct: { display: "flex", flexWrap: "wrap", gap: 6 },
    linkStatus: { display: "flex", alignItems: "center", gap: 8, fontSize: 12.5, color: t.muted, margin: "-4px 0 8px" },

    rank: {
      ...btnReset,
      ...focus,
      display: "grid",
      gridTemplateColumns: "22px 36px minmax(0, 1fr) 90px",
      gap: 10,
      alignItems: "center",
      padding: "6px 0",
      width: "100%",
      borderRadius: 8,
      "& b": { whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" },
      "&:hover b": { color: t.greenInk },
    },
    rankI: { color: t.muted, fontWeight: 800, fontVariantNumeric: "tabular-nums", textAlign: "right" },
    bar: { height: 8, borderRadius: 4, background: t.line2, overflow: "hidden", "& i": { display: "block", height: "100%", background: t.green, borderRadius: 4 } },

    // All artists
    tools: {
      display: "flex",
      flexWrap: "wrap",
      alignItems: "center",
      gap: 8,
      marginBottom: 20,
      position: "sticky",
      top: 0,
      zIndex: 3,
      background: t.bg,
      padding: "8px 0",
      "@media (max-width: 600px)": { display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr) auto" },
    },
    search: {
      display: "flex",
      alignItems: "center",
      gap: 8,
      height: 38,
      padding: "0 12px",
      borderRadius: 19,
      border: `1px solid ${t.line}`,
      background: t.paper,
      flex: "1 1 220px",
      minWidth: 0,
      color: t.muted,
      "& input": { flex: 1, minWidth: 0, border: 0, outline: 0, background: "transparent", color: t.ink, font: "inherit" },
      "&:focus-within": { borderColor: t.green },
      "@media (max-width: 600px)": { gridColumn: "1 / -1" },
    },
    select: {
      height: 38,
      borderRadius: 10,
      border: `1px solid ${t.line}`,
      background: t.paper,
      color: t.ink,
      padding: "0 10px",
      fontWeight: 600,
      font: "inherit",
      maxWidth: "100%",
      ...focus,
      "@media (max-width: 600px)": { width: "100%", minWidth: 0 },
    },
    favChip: {
      ...btnReset,
      ...focus,
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      height: 38,
      padding: "0 12px",
      borderRadius: 19,
      border: `1px solid ${t.line}`,
      background: t.paper,
      fontSize: 13,
      fontWeight: 500,
      whiteSpace: "nowrap",
      "& svg": { fontSize: 18 },
      "&:hover": { background: t.hover },
      "@media (max-width: 600px)": { width: 38, padding: 0, "& span": { display: "none" } },
    },
    favChipOn: { background: t.ink, color: t.paper, borderColor: t.ink, "&:hover": { background: t.ink } },
    sec: { marginBottom: 26, scrollMarginTop: 70 },
    secH: {
      display: "flex",
      alignItems: "center",
      gap: 10,
      marginBottom: 10,
      flexWrap: "wrap",
      "@media (max-width: 700px)": { rowGap: 2 },
    },
    secT: { display: "flex", alignItems: "center", gap: 10, minWidth: 0, "@media (max-width: 700px)": { flexBasis: "100%" } },
    dot: { width: 14, height: 14, borderRadius: 4, flex: "none" },
    secH2: { margin: 0, fontSize: 19, fontWeight: 800, letterSpacing: "-0.01em" },
    secM: { color: t.muted, fontSize: 13 },
    selCount: {
      height: 22,
      padding: "0 9px",
      borderRadius: 11,
      background: t.green,
      color: t.onGreen,
      fontSize: 12,
      fontWeight: 700,
      display: "inline-flex",
      alignItems: "center",
      whiteSpace: "nowrap",
    },
    acts: { display: "flex", alignItems: "center", gap: 2 },
    grid: {
      display: "grid",
      gridTemplateColumns: `repeat(auto-fill, minmax(${CARD_MIN}px, 1fr))`,
      gap: CARD_GAP,
      "@media (max-width: 600px)": { gridTemplateColumns: "1fr" },
    },
    art: {
      display: "grid",
      gridTemplateColumns: "44px minmax(0, 1fr) auto",
      gap: 10,
      alignItems: "center",
      padding: "8px 10px 8px 8px",
      borderRadius: 12,
      background: t.paper,
      border: `1px solid ${t.line2}`,
      cursor: "pointer",
      minWidth: 0,
      ...focus,
      "&:hover": { borderColor: t.line, boxShadow: t.sh1 },
      "& b": { display: "block", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" },
      "& small": {
        display: "block",
        color: t.muted,
        fontSize: 12,
        whiteSpace: "nowrap",
        overflow: "hidden",
        textOverflow: "ellipsis",
      },
    },
    artSel: { borderColor: t.greenD, background: t.tint },
    fv: { color: t.greenD },
    nw: { color: t.greenInk, fontWeight: 700 },
    artEnd: { display: "flex", alignItems: "center", gap: 4 },
    ck: {
      ...btnReset,
      ...focus,
      width: 34,
      height: 34,
      borderRadius: "50%",
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      color: t.muted,
      "&:hover": { background: t.hover, color: t.ink },
      "& svg": { fontSize: 20 },
    },
    ckOn: { color: t.greenD },
    empty: { padding: "48px 24px", textAlign: "center", color: t.muted },
    elseH: { fontSize: 13, fontWeight: 700, color: t.muted, margin: "28px 0 10px" },
    elseList: { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: 8 },
    else: {
      ...btnReset,
      ...focus,
      display: "flex",
      alignItems: "center",
      gap: 10,
      padding: "8px 12px 8px 8px",
      borderRadius: 10,
      border: `1px dashed ${t.line}`,
      background: t.paper,
      minWidth: 0,
      "&:hover": { background: t.hover },
      "& b": { display: "block", fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
      "& small": { color: t.muted, fontSize: 12 },
    },
    tray: {
      position: "fixed",
      left: "50%",
      transform: "translateX(-50%)",
      zIndex: 1200,
      display: "flex",
      alignItems: "center",
      gap: 10,
      padding: "8px 8px 8px 16px",
      borderRadius: 14,
      width: "max-content",
      maxWidth: "calc(100vw - 24px)",
      background: HERO_BLACK,
      color: "#fff",
      boxShadow: t.sh6,
      "& b": { whiteSpace: "nowrap" },
    },
    faces: { display: "flex", "& > *": { border: `2px solid ${HERO_BLACK}`, marginLeft: -8 }, "& > *:first-child": { marginLeft: 0 } },
    trayGhost: { color: "#fff", border: 0, background: "transparent", "&:hover": { background: "rgba(255,255,255,0.1)" } },
    loading: { background: t.paper, border: `1px solid ${t.line}`, borderRadius: 14, padding: 20, display: "grid", gap: 10 },
  };
});

const cx = (...names) => names.filter(Boolean).join(" ");
const slug = (s) => String(s || "").toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-");

function useWidth(ref) {
  const [w, setW] = React.useState(0);
  React.useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const update = () => setW(el.clientWidth);
    update();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", update);
      return () => window.removeEventListener("resize", update);
    }
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return w;
}

const releaseKey = (r, analysis) => {
  if (r.src === "sp") return { code: camelotOf(r.key, r.mode), bpm: r.tempo };
  const a = analysis[r.urn];
  return a && a.camelot ? { code: a.camelot, bpm: a.bpmOverride != null ? a.bpmOverride : a.bpm } : null;
};

function Hero({ classes, release, view, analysis, more, onOpen, onJump }) {
  const k = releaseKey(release, analysis);
  const name = (view && view.name) || "";
  return (
    <section className={classes.hero} aria-label="Newest from your favorites">
      <span className={classes.heroCover}>
        <Cover src={release.image} size="100%" radius={0} eager />
      </span>
      <div style={{ minWidth: 0 }}>
        <div className={classes.kick}>
          <NewBadge />
          <VersionChip type={release.type} onDark />
          <span className={classes.when}>
            <BrandMark src={release.src} />
            {shortDate(release.date)}
          </span>
        </div>
        <h1 className={classes.heroTitle}>{release.title}</h1>
        <button className={classes.who} onClick={onOpen}>
          <ArtistAvatar name={name} image={view && view.image} size={34} />
          {name}
        </button>
        <div className={classes.facts}>
          {k && k.code && (
            <span>
              Key
              <b>
                <KeyChip code={k.code} />
              </b>
            </span>
          )}
          {k && k.bpm ? (
            <span>
              BPM<b>{Math.round(k.bpm)}</b>
            </span>
          ) : null}
          <span>
            Release<b>{release.group}</b>
          </span>
        </div>
        <div className={classes.btns}>
          <button className={cx(classes.btn, classes.btnPrimary)} onClick={onOpen}>
            <PlaylistPlay /> Open {name}
          </button>
          {more > 0 && (
            <button className={cx(classes.btn, classes.heroGhost)} onClick={onJump}>
              <ExpandMore /> {more} more new
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

function ReleaseRow({ classes, release, view, analysis, onOpen }) {
  const k = releaseKey(release, analysis);
  const a = release.src === "sc" ? analysis[release.urn] : null;
  const pending = release.src === "sc" && !release.isSet && (!a || a.status === "loading");
  return (
    <button className={classes.relRow} onClick={onOpen} aria-label={`${release.title} by ${(view && view.name) || ""}`}>
      <Cover src={release.thumb || release.image} size={48} />
      <span style={{ minWidth: 0 }}>
        <b>{release.title}</b> <VersionChip type={release.type} onDark={false} />
        <small>{(view && view.name) || ""}</small>
      </span>
      <span className={classes.relKey}>
        <BrandMark src={release.src} />
        {k && k.code ? (
          <>
            <KeyChip code={k.code} />
            {k.bpm ? <span style={{ fontVariantNumeric: "tabular-nums" }}>{Math.round(k.bpm)}</span> : null}
          </>
        ) : pending ? (
          <CircularProgress size={14} className={classes.spin} aria-label="Analyzing" />
        ) : null}
      </span>
    </button>
  );
}

function ReviewMini({ classes, view, cands, onLink, onNotThis, onMore }) {
  const c = cands[0];
  const meta = [
    c.user.followers != null ? `${compactCount(c.user.followers)} followers` : null,
    ...evidenceLabels(c.evidence),
  ].filter(Boolean);
  return (
    <article className={classes.mini} aria-label={view.name}>
      <div className={classes.pair}>
        <ArtistAvatar name={view.name} image={view.image} size={46} />
        <LinkIcon />
        <ArtistAvatar name={c.user.username} image={c.user.avatar} size={46} />
      </div>
      <div>
        <span className={classes.miniName}>{view.name}</span>{" "}
        <span className={classes.handle}>@{c.user.permalink || c.user.username}</span>
        <div className={classes.miniMeta}>{meta.join(" · ")}</div>
      </div>
      <div className={classes.miniAct}>
        <button className={cx(classes.btn, classes.btnSm, classes.btnSc)} onClick={onLink}>
          <LinkIcon /> Link
        </button>
        <button className={cx(classes.btn, classes.btnSm)} onClick={onNotThis}>
          Not this
        </button>
        {cands.length > 1 && (
          <button className={cx(classes.btn, classes.btnSm, classes.btnGhost)} onClick={onMore}>
            +{cands.length - 1} more
          </button>
        )}
      </div>
    </article>
  );
}

const ArtistCard = React.memo(function ArtistCard({ classes, view, fresh, selected, onOpen, onToggle, muted, hiddenView, onUnhide }) {
  const sub = [`${view.tracks} track${view.tracks === 1 ? "" : "s"}`, ...view.subs.slice(0, 2)].join(" · ");
  return (
    <div
      className={cx(classes.art, selected && classes.artSel)}
      role="button"
      tabIndex={0}
      aria-label={view.name}
      onClick={() => onOpen(view.key)}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen(view.key);
        }
      }}
    >
      <ArtistAvatar name={view.name} image={view.image} size={44} />
      <span style={{ minWidth: 0 }}>
        <b>
          {view.name}
          {view.favorite && (
            <span className={classes.fv} aria-label="Favorite">
              {" "}
              ★
            </span>
          )}
        </b>
        <small>
          {view.favorite && fresh ? <span className={classes.nw}>{fresh} new · </span> : null}
          {sub}
        </small>
      </span>
      <span className={classes.artEnd}>
        <LinkGlyphs view={view} muted={muted} />
        {hiddenView ? (
          <button
            className={classes.ck}
            aria-label={`Unhide ${view.name}`}
            onClick={(e) => {
              e.stopPropagation();
              onUnhide(view);
            }}
          >
            <Visibility />
          </button>
        ) : (
          <button
            className={cx(classes.ck, selected && classes.ckOn)}
            aria-label={`Select ${view.name}`}
            aria-pressed={selected}
            onClick={(e) => {
              e.stopPropagation();
              onToggle(view.key);
            }}
          >
            {selected ? <CheckBox /> : <CheckBoxOutlineBlank />}
          </button>
        )}
      </span>
    </div>
  );
});

export default function DiscoSearch({ bottomInset = 0 }) {
  const classes = useStyles();
  const theme = useTheme();
  const t = tokens(theme);
  const isPhone = useMediaQuery("(max-width:600px)", { noSsr: true });
  const d = useDisco();

  const [q, setQ] = React.useState("");
  const [sort, setSort] = React.useState("affinity");
  const [fav, setFav] = React.useState(false);
  const [showHidden, setShowHidden] = React.useState(false);
  const [selected, setSelected] = React.useState(() => new Set());
  const [openSecs, setOpenSecs] = React.useState(() => new Set());
  const [elsewhere, setElsewhere] = React.useState([]);
  const rootRef = React.useRef(null);
  const width = useWidth(rootRef);

  const { canLoad, phase, ensureLoaded } = d;
  React.useEffect(() => {
    if (canLoad && phase === "idle") ensureLoaded();
  }, [canLoad, phase, ensureLoaded]);

  const list = React.useMemo(
    () => filterArtists(d.views, { q, fav, showHidden, sort }),
    [d.views, q, fav, showHidden, sort]
  );
  const sections = React.useMemo(() => groupByGenre(list), [list]);
  const hiddenCount = React.useMemo(() => d.views.filter((v) => v.hidden).length, [d.views]);
  const visibleCount = d.views.length - hiddenCount;

  const freshByKey = React.useMemo(() => {
    const m = new Map();
    d.radarNew.forEach((r) => (r.newFor || [r.artistKey]).forEach((k) => m.set(k, (m.get(k) || 0) + 1)));
    return m;
  }, [d.radarNew]);
  // Everyone among your favorites credited on a release.
  const releaseWho = (r) => {
    const keys = r.artistKeys || [r.artistKey];
    const vs = keys.map((k) => d.viewsByKey.get(k) || { name: (d.stored.get(k) || {}).name || "", image: null });
    return { keys, name: vs.map((v) => v.name).filter(Boolean).join(" & "), image: vs[0] ? vs[0].image : null };
  };

  // New SoundCloud releases get key/BPM through the shared analysis queue.
  const { analysis: scAnalysis, enqueueAll } = useScAnalysis();
  React.useEffect(() => {
    const tracks = d.radarNew.filter((r) => r.src === "sc" && r.sc && !r.isSet).map((r) => r.sc);
    if (tracks.length) enqueueAll(tracks);
  }, [d.radarNew, enqueueAll]);

  const reviewList = React.useMemo(
    () =>
      d.views
        .filter((v) => !v.hidden && d.review.has(v.key) && v.link === "review")
        .sort((a, b) => b.tracks - a.tracks),
    [d.views, d.review]
  );
  const top = React.useMemo(
    () => d.views.filter((v) => !v.hidden && !v.external).sort((a, b) => b.tracks - a.tracks).slice(0, 8),
    [d.views]
  );

  // Artists outside your library, as you type.
  React.useEffect(() => {
    const query = q.trim();
    if (query.length < 2 || phase !== "ready") {
      setElsewhere([]);
      return undefined;
    }
    let alive = true;
    const timer = setTimeout(() => {
      d.searchElsewhere(query)
        .then((r) => alive && setElsewhere(r))
        .catch(() => alive && setElsewhere([]));
    }, 450);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, phase]);

  const cols = Math.max(1, Math.floor(((width || 1000) + CARD_GAP) / (CARD_MIN + CARD_GAP)));
  const cap = isPhone ? 6 : Math.max(4, cols * 2);

  const openOne = React.useCallback((key) => d.openCrate([key]), [d]);
  const toggleSel = React.useCallback(
    (key) =>
      setSelected((prev) => {
        const next = new Set(prev);
        if (next.has(key)) next.delete(key);
        else next.add(key);
        return next;
      }),
    []
  );
  const unhide = React.useCallback((v) => d.setHidden(v.key, false, v.name), [d]);

  const jumpTo = (id) => {
    const el = document.getElementById(id);
    if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 70, behavior: "smooth" });
  };

  const hero = d.radarNew[0];
  const rest = d.radarNew.slice(1);
  const loadingNow = phase === "loading" || phase === "profiles" || (phase === "idle" && canLoad);

  if (!d.index) {
    return (
      <div className={classes.root} ref={rootRef}>
        {phase === "error" ? (
          <div className={classes.loading}>
            <b>Couldn't load your library</b>
            <div>
              <button className={classes.btn} onClick={() => ensureLoaded()}>
                Try again
              </button>
            </div>
          </div>
        ) : (
          <div className={classes.loading} aria-live="polite">
            <b>
              {d.progress && d.progress.phase === "crates"
                ? `Reading your crates · ${d.progress.done} / ${d.progress.total}`
                : loadingNow
                ? "Reading your crates"
                : "DiscoSearch"}
            </b>
            <LinearProgress
              variant={d.progress && d.progress.total ? "determinate" : "indeterminate"}
              value={d.progress && d.progress.total ? (100 * d.progress.done) / d.progress.total : 0}
            />
          </div>
        )}
      </div>
    );
  }

  const groups = [];
  rest.forEach((r) => {
    const g = weekBucket(r.date);
    if (!groups.length || groups[groups.length - 1].g !== g) groups.push({ g, items: [] });
    groups[groups.length - 1].items.push(r);
  });

  const selKeys = Array.from(selected).filter((k) => d.viewsByKey.has(k));
  const selViews = selKeys.map((k) => d.viewsByKey.get(k));

  return (
    <div className={classes.root} ref={rootRef}>
      {d.phase === "profiles" && d.progress && (
        <div className={classes.loading} aria-live="polite">
          <b>Loading artist photos · {d.progress.done} / {d.progress.total}</b>
          <LinearProgress variant="determinate" value={d.progress.total ? (100 * d.progress.done) / d.progress.total : 0} />
        </div>
      )}

      {hero && (
        <Hero
          classes={classes}
          release={hero}
          view={releaseWho(hero)}
          analysis={scAnalysis}
          more={rest.length}
          onOpen={() => d.openCrate(releaseWho(hero).keys)}
          onJump={() => jumpTo("disco-new")}
        />
      )}

      <div className={cx(classes.tl, !rest.length && classes.tlSolo)}>
        {rest.length > 0 && (
          <section id="disco-new" aria-label="More new from favorites" style={{ scrollMarginTop: 16, minWidth: 0 }}>
            <div className={classes.h}>
              <h2 className={classes.h2}>More new from favorites</h2>
              <span className={classes.count}>{rest.length}</span>
            </div>
            {groups.map((gr) => (
              <div className={classes.tlGroup} key={gr.g}>
                <div className={classes.tlGh}>{gr.g}</div>
                {gr.items.map((r) => (
                  <div className={classes.tlItem} key={r.id}>
                    <div className={classes.tlDate}>{shortDate(r.date)}</div>
                    <div className={classes.tlRail} />
                    <ReleaseRow
                      classes={classes}
                      release={r}
                      view={releaseWho(r)}
                      analysis={scAnalysis}
                      onOpen={() => d.openCrate(releaseWho(r).keys)}
                    />
                  </div>
                ))}
              </div>
            ))}
          </section>
        )}
        <aside className={cx(classes.side, !rest.length && classes.sideSolo)}>
          {(reviewList.length > 0 || d.linking) && (
            <div className={classes.card}>
              <div className={classes.h}>
                <h2 className={cx(classes.h2, classes.cardH2)}>Links to review</h2>
                {reviewList.length > 0 && <span className={cx(classes.count, classes.countSc)}>{reviewList.length}</span>}
                <span className={classes.grow} />
                {reviewList.length > 0 && (
                  <button className={classes.textLink} onClick={() => d.openReview()}>
                    All <ChevronRight fontSize="small" />
                  </button>
                )}
              </div>
              {d.linking && (
                <div className={classes.linkStatus} aria-live="polite">
                  <CircularProgress size={12} className={classes.spin} />
                  {d.linking.step}
                  {d.linking.total ? ` · ${d.linking.done} / ${d.linking.total}` : ""}
                </div>
              )}
              {reviewList.slice(0, 2).map((v) => (
                <ReviewMini
                  key={v.key}
                  classes={classes}
                  view={v}
                  cands={d.review.get(v.key)}
                  onLink={() => d.linkAccount(v.key, d.review.get(v.key)[0].user, "You")}
                  onNotThis={() => d.dismissCandidates(v.key, [d.review.get(v.key)[0].user.id])}
                  onMore={() => d.openReview(v.key)}
                />
              ))}
            </div>
          )}
          <div className={classes.card}>
            <div className={classes.h}>
              <h2 className={cx(classes.h2, classes.cardH2)}>Most in your library</h2>
            </div>
            {top.map((v, i) => (
              <button className={classes.rank} key={v.key} onClick={() => openOne(v.key)}>
                <span className={classes.rankI}>{i + 1}</span>
                <ArtistAvatar name={v.name} image={v.image} size={36} />
                <b>{v.name}</b>
                <span className={classes.bar} title={`${v.tracks} tracks`}>
                  <i style={{ width: `${Math.round((v.tracks / Math.max(1, top[0].tracks)) * 100)}%` }} />
                </span>
              </button>
            ))}
          </div>
        </aside>
      </div>

      <section aria-label="All artists" style={{ minWidth: 0 }}>
        <div className={classes.h}>
          <h2 className={classes.h2}>{showHidden ? "Hidden artists" : "All artists"}</h2>
          <span className={cx(classes.count, classes.countMute)}>{showHidden ? hiddenCount : visibleCount}</span>
          <span className={classes.grow} />
          {(hiddenCount > 0 || showHidden) && (
            <button className={classes.textLink} onClick={() => setShowHidden((v) => !v)}>
              {showHidden ? "All artists" : `Hidden ${hiddenCount}`}
            </button>
          )}
        </div>
        <div className={classes.tools}>
          <label className={classes.search}>
            <Search fontSize="small" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search artists"
              aria-label="Search artists"
              autoComplete="off"
            />
          </label>
          <select
            className={classes.select}
            aria-label="Jump to genre"
            value=""
            onChange={(e) => e.target.value && jumpTo(`g-${e.target.value}`)}
          >
            <option value="">Jump to genre</option>
            {sections.map(([g]) => (
              <option key={g} value={slug(g)}>
                {g}
              </option>
            ))}
          </select>
          <select className={classes.select} aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value)}>
            {Object.entries(SORTS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <button
            className={cx(classes.favChip, fav && classes.favChipOn)}
            aria-pressed={fav}
            aria-label="Favorites"
            onClick={() => setFav((v) => !v)}
          >
            <Star />
            <span>Favorites</span>
          </button>
        </div>

        {sections.map(([g, arts]) => {
          const isOpen = openSecs.has(g) || !!q.trim();
          const nSel = arts.filter((a) => selected.has(a.key)).length;
          const allSel = nSel === arts.length;
          const tracks = arts.reduce((n, a) => n + a.tracks, 0);
          return (
            <section className={classes.sec} id={`g-${slug(g)}`} key={g} aria-label={g}>
              <div className={classes.secH}>
                <div className={classes.secT}>
                  <span className={classes.dot} style={{ background: genreColor(g) }} />
                  <h2 className={classes.secH2}>{g}</h2>
                  {nSel > 0 && <span className={classes.selCount}>{nSel} selected</span>}
                </div>
                <span className={classes.secM}>
                  {arts.length} artist{arts.length === 1 ? "" : "s"} · {tracks} tracks
                </span>
                <span className={classes.grow} />
                {!showHidden && (
                  <span className={classes.acts}>
                    <button
                      className={classes.textLink}
                      aria-pressed={allSel}
                      onClick={() =>
                        setSelected((prev) => {
                          const next = new Set(prev);
                          arts.forEach((a) => (allSel ? next.delete(a.key) : next.add(a.key)));
                          return next;
                        })
                      }
                    >
                      {allSel ? "Clear" : "Select all"}
                    </button>
                    {arts.length > cap && !q.trim() && (
                      <button
                        className={classes.textLink}
                        aria-expanded={isOpen}
                        onClick={() =>
                          setOpenSecs((prev) => {
                            const next = new Set(prev);
                            if (next.has(g)) next.delete(g);
                            else next.add(g);
                            return next;
                          })
                        }
                      >
                        {isOpen ? "Show less" : `Show all ${arts.length}`}
                      </button>
                    )}
                  </span>
                )}
              </div>
              <div className={classes.grid}>
                {(isOpen ? arts : arts.slice(0, cap)).map((v) => (
                  <ArtistCard
                    key={v.key}
                    classes={classes}
                    view={v}
                    fresh={freshByKey.get(v.key) || 0}
                    selected={selected.has(v.key)}
                    onOpen={openOne}
                    onToggle={toggleSel}
                    muted={t.muted}
                    hiddenView={showHidden}
                    onUnhide={unhide}
                  />
                ))}
              </div>
            </section>
          );
        })}
        {!sections.length && <div className={classes.empty}>No artists match.</div>}

        {elsewhere.length > 0 && (
          <>
            <h3 className={classes.elseH}>Not in your library</h3>
            <div className={classes.elseList}>
              {elsewhere.map((a) => (
                <button
                  key={a.key}
                  className={classes.else}
                  onClick={() =>
                    d.openCrate([a.key], {
                      [a.key]: a.src === "sp" ? { name: a.name, spotifyId: a.spotifyId, image: a.image } : { name: a.name, scUser: a.scUser, image: a.image },
                    })
                  }
                >
                  <ArtistAvatar name={a.name} image={a.image} size={40} />
                  <span style={{ minWidth: 0, flex: 1 }}>
                    <b>{a.name}</b>
                    <small>
                      {[
                        a.followers != null ? `${compactCount(a.followers)} followers` : null,
                        a.src === "sp" ? (a.genres || [])[0] : a.uploads != null ? `${a.uploads} uploads` : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </small>
                  </span>
                  <BrandMark src={a.src} size={18} />
                </button>
              ))}
            </div>
          </>
        )}
      </section>

      {selViews.length > 0 && (
        <div
          className={classes.tray}
          role="region"
          aria-label="Selected artists"
          style={{ bottom: bottomInset + 12 }}
        >
          <span className={classes.faces}>
            {selViews.slice(0, 4).map((v) => (
              <ArtistAvatar key={v.key} name={v.name} image={v.image} size={28} />
            ))}
          </span>
          <b>{selViews.length} selected</b>
          <button className={cx(classes.btn, classes.btnSm, classes.trayGhost)} onClick={() => setSelected(new Set())}>
            Clear
          </button>
          <button
            className={cx(classes.btn, classes.btnSm, classes.btnPrimary)}
            style={{ border: 0 }}
            onClick={() => d.openCrate(selKeys)}
          >
            <PlaylistPlay /> Open
          </button>
        </div>
      )}
    </div>
  );
}
