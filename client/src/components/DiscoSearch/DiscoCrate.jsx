// A DiscoSearch crate: one or more artists' whole discography across Spotify
// and SoundCloud, shown in the same crate view as the Library.

import React from "react";
import {
  CircularProgress,
  Menu,
  MenuItem,
  Popover,
  makeStyles,
  useMediaQuery,
  useTheme,
} from "@material-ui/core";
import {
  Add,
  ArrowDropDown,
  Block,
  CheckCircle,
  Close as CloseIcon,
  MoreVert,
  Search,
  Star,
  StarBorder,
} from "@material-ui/icons";

import CombinedPlaylist from "../PLLibrary/CombinedPlaylist";
import { useScAnalysis } from "../SoundCloud/ScAnalysis";
import { useDisco } from "./DiscoContext";
import { ArtistAvatar, BrandMark, HERO_BLACK, NewBadge, SC_ORANGE, VersionChip } from "./DiscoBits";
import { agoLabel, collaborators } from "../../utils/disco/artistModel";
import { readDiscography, writeDiscography, RADAR_WINDOW_MS } from "../../utils/disco/discoCache";
import { fetchEditsByOthers, fetchScUploads, fetchSpotifyDiscography } from "../../utils/disco/discoData";
import { filterScUploads, itemReleaseMs, scTitleFor } from "../../utils/disco/discography";
import { GENRES } from "../../utils/disco/genres";
import { TRACK_TYPES, titleKey, trackType } from "../../utils/disco/names";

const STREAM_CAP_LABEL = (n) => n.toLocaleString();

const useStyles = makeStyles((theme) => {
  const phone = "@media (max-width: 760px)";
  const pill = {
    display: "inline-flex",
    alignItems: "center",
    gap: 6,
    height: 30,
    padding: "0 12px",
    borderRadius: 15,
    fontSize: 13,
    fontWeight: 500,
    whiteSpace: "nowrap",
    font: "inherit",
    cursor: "pointer",
    border: 0,
    "&:focus-visible": { outline: "2px solid #1ed760", outlineOffset: 2 },
    "& i": { fontStyle: "normal", fontSize: 11.5, opacity: 0.65, fontVariantNumeric: "tabular-nums" },
  };
  return {
    head: { background: HERO_BLACK, color: "#fff", padding: "4px 16px 0", [phone]: { padding: "0 8px" } },
    ah: {
      display: "grid",
      gridTemplateColumns: "auto minmax(0, 1fr) auto",
      gap: 20,
      alignItems: "center",
      padding: "8px 0 18px",
      [phone]: { gridTemplateColumns: "auto minmax(0, 1fr)", gap: 14, padding: "4px 0 14px" },
    },
    portrait: { boxShadow: "0 6px 18px rgba(0,0,0,0.4)" },
    stack: { display: "flex", "& > *": { border: `3px solid ${HERO_BLACK}`, marginLeft: -22 }, "& > *:first-child": { marginLeft: 0 } },
    name: {
      display: "flex",
      alignItems: "center",
      gap: 10,
      "& h2": {
        margin: 0,
        fontSize: 34,
        fontWeight: 800,
        letterSpacing: "-0.02em",
        lineHeight: 1.1,
        overflowWrap: "anywhere",
        [phone]: { fontSize: 24 },
      },
    },
    iconBtn: {
      font: "inherit",
      background: "none",
      border: 0,
      cursor: "pointer",
      width: 38,
      height: 38,
      flex: "none",
      borderRadius: "50%",
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      color: "rgba(255,255,255,0.75)",
      "&:hover": { background: "rgba(255,255,255,0.1)" },
      "&:focus-visible": { outline: "2px solid #1ed760", outlineOffset: 2 },
    },
    starOn: { color: "#1ed760" },
    genre: {
      font: "inherit",
      background: "none",
      border: 0,
      padding: 0,
      cursor: "pointer",
      textAlign: "left",
      color: "rgba(255,255,255,0.72)",
      marginTop: 4,
      fontSize: 13.5,
      "&:hover": { color: "#fff", textDecoration: "underline" },
      "&:focus-visible": { outline: "2px solid #1ed760", outlineOffset: 2 },
    },
    stats: { color: "rgba(255,255,255,0.72)", marginTop: 2, fontSize: 13.5, "& b": { color: "#fff", fontWeight: 700 } },
    links: { display: "flex", flexWrap: "wrap", gap: 8, marginTop: 12 },
    src: {
      ...pill,
      gap: 7,
      padding: "0 12px 0 9px",
      border: "1px solid rgba(255,255,255,0.22)",
      background: "transparent",
      color: "#fff",
      textDecoration: "none",
      "&:hover": { background: "rgba(255,255,255,0.08)" },
      "& small": { color: "rgba(255,255,255,0.55)", fontSize: 11.5 },
    },
    srcAdd: { borderStyle: "dashed", color: "rgba(255,255,255,0.82)" },
    collab: { alignSelf: "start", paddingTop: 6, maxWidth: 360, [phone]: { gridColumn: "1 / -1", maxWidth: "none", paddingTop: 0 } },
    collabH: { color: "rgba(255,255,255,0.6)", fontSize: 12, fontWeight: 600, marginBottom: 8 },
    collabs: { display: "flex", flexWrap: "wrap", gap: 6 },
    collabBtn: {
      ...pill,
      gap: 7,
      height: 32,
      padding: "0 11px 0 3px",
      borderRadius: 16,
      background: "rgba(255,255,255,0.08)",
      color: "#fff",
      "&:hover": { background: "rgba(255,255,255,0.16)" },
    },
    status: {
      display: "flex",
      flexWrap: "wrap",
      alignItems: "center",
      gap: "8px 18px",
      padding: "10px 0 12px",
      borderTop: "1px solid rgba(255,255,255,0.1)",
      fontSize: 12.5,
      color: "rgba(255,255,255,0.7)",
      "& b": { color: "#fff", fontWeight: 600, fontVariantNumeric: "tabular-nums" },
    },
    meter: {
      display: "inline-block",
      width: 90,
      height: 6,
      borderRadius: 3,
      background: "rgba(255,255,255,0.16)",
      position: "relative",
      overflow: "hidden",
      verticalAlign: "middle",
      margin: "0 6px",
      "& i": { position: "absolute", top: 0, bottom: 0, left: 0, background: SC_ORANGE, borderRadius: 3 },
    },
    resume: { ...pill, height: 24, padding: "0 10px", background: SC_ORANGE, color: "#fff" },
    chips: {
      display: "flex",
      flexWrap: "wrap",
      alignItems: "center",
      gap: 8,
      padding: "2px 16px 14px",
      [phone]: { padding: "4px 8px 10px" },
    },
    tchip: { ...pill, background: "rgba(255,255,255,0.08)", color: "#fff", "&:hover": { background: "rgba(255,255,255,0.16)" } },
    tchipOn: { background: "#fff", color: HERO_BLACK, "&:hover": { background: "#fff" } },
    tog: { background: "transparent", border: "1px solid rgba(255,255,255,0.3)" },
    togOn: { background: "#1ed760", borderColor: "#1ed760", color: "#08210f", "&:hover": { background: "#1ed760" } },
    sep: { width: 1, height: 22, background: "rgba(255,255,255,0.2)", margin: "0 4px", [phone]: { display: "none" } },
    typeSel: {
      ...pill,
      position: "relative",
      padding: "0 10px",
      background: "#fff",
      color: HERO_BLACK,
      fontWeight: 600,
      "& select": {
        appearance: "none",
        WebkitAppearance: "none",
        border: 0,
        outline: 0,
        background: "transparent",
        font: "inherit",
        fontWeight: 600,
        color: "inherit",
        paddingRight: 14,
      },
      "& svg": { position: "absolute", right: 4, pointerEvents: "none", fontSize: 18 },
    },
    adornInline: { display: "inline-flex", alignItems: "center", gap: 6, marginLeft: 6, verticalAlign: "middle" },
    inLib: { color: "#1db954", fontSize: 16 },
    group: { fontSize: 12, color: theme.palette.text.secondary, fontWeight: 400, marginTop: 2 },
    lm: { width: 300, padding: 6, maxWidth: "calc(100vw - 24px)" },
    lmInput: {
      display: "flex",
      gap: 6,
      margin: "4px 6px 8px",
      "& input": {
        flex: 1,
        minWidth: 0,
        height: 34,
        border: `1px solid ${theme.palette.divider}`,
        borderRadius: 8,
        padding: "0 10px",
        background: theme.palette.background.paper,
        color: theme.palette.text.primary,
        font: "inherit",
      },
    },
    lmErr: { color: theme.palette.error.main, fontSize: 12.5, margin: "-2px 8px 6px" },
    lmBtn: { height: 34, borderRadius: 8, border: 0, padding: "0 12px", background: SC_ORANGE, color: "#fff", fontWeight: 600, cursor: "pointer", font: "inherit" },
    tagEditor: { padding: 16, width: 300, maxWidth: "calc(100vw - 24px)", display: "grid", gap: 12 },
    tagRow: { display: "flex", flexWrap: "wrap", gap: 6 },
    tag: {
      display: "inline-flex",
      alignItems: "center",
      gap: 4,
      height: 26,
      padding: "0 4px 0 10px",
      borderRadius: 13,
      background: theme.palette.action.selected,
      fontSize: 13,
      "& button": { font: "inherit", background: "none", border: 0, cursor: "pointer", display: "inline-flex", padding: 2, color: "inherit" },
    },
    field: {
      height: 34,
      border: `1px solid ${theme.palette.divider}`,
      borderRadius: 8,
      padding: "0 10px",
      background: theme.palette.background.paper,
      color: theme.palette.text.primary,
      font: "inherit",
      width: "100%",
    },
    label: { fontSize: 12, fontWeight: 700, color: theme.palette.text.secondary, marginBottom: 4 },
  };
});

const cx = (...names) => names.filter(Boolean).join(" ");

// Loads one artist's discography: cached copy first, then a fresh fetch.
function ArtistLoader({ artistKey, spotifyId, scUrns, name, onData }) {
  const { spotifyWebApi, spotifyRetry, scFetch } = useDisco();
  const scSig = scUrns.join(",");

  React.useEffect(() => {
    let alive = true;
    readDiscography(artistKey).then((c) => alive && c && onData(artistKey, { cached: c }));
    return () => {
      alive = false;
    };
  }, [artistKey, onData]);

  React.useEffect(() => {
    if (!spotifyId) {
      onData(artistKey, { sp: null, spDone: true });
      return undefined;
    }
    let alive = true;
    onData(artistKey, { spDone: false });
    fetchSpotifyDiscography({ spotifyId, spotifyWebApi, spotifyRetry })
      .then((sp) => alive && onData(artistKey, { sp, spDone: true }))
      .catch((e) => {
        console.warn("DiscoSearch: Spotify discography failed", e && e.message);
        if (alive) onData(artistKey, { spDone: true, spError: true });
      });
    return () => {
      alive = false;
    };
  }, [artistKey, spotifyId, spotifyWebApi, spotifyRetry, onData]);

  React.useEffect(() => {
    if (!scSig) {
      onData(artistKey, { sc: [], scDone: true });
      return undefined;
    }
    if (!scFetch) {
      onData(artistKey, { scDone: true, scError: true });
      return undefined;
    }
    let alive = true;
    onData(artistKey, { scDone: false });
    fetchScUploads(scFetch, scSig.split(","))
      .then((sc) => alive && onData(artistKey, { sc, scDone: true }))
      .catch((e) => {
        console.warn("DiscoSearch: SoundCloud uploads failed", e && e.message);
        if (alive) onData(artistKey, { scDone: true, scError: true });
      });
    return () => {
      alive = false;
    };
  }, [artistKey, scSig, scFetch, onData]);

  React.useEffect(() => {
    if (!scFetch || !name) {
      onData(artistKey, { editsDone: true, editsError: !scFetch });
      return undefined;
    }
    let alive = true;
    const own = scSig ? scSig.split(",").map((u) => u.split(":").pop()) : [];
    fetchEditsByOthers(scFetch, name, own)
      .then((edits) => alive && onData(artistKey, { edits, editsDone: true }))
      .catch(() => alive && onData(artistKey, { editsDone: true, editsError: true }));
    return () => {
      alive = false;
    };
  }, [artistKey, name, scSig, scFetch, onData]);

  return null;
}

const pick = (part, field) => {
  if (!part) return undefined;
  if (part[field] !== undefined) return part[field];
  return part.cached ? part.cached[field] : undefined;
};

// What we know about an artist that isn't in your library (yet).
function externalView(key, ref, stored, profiles) {
  const spotifyId = key.startsWith("sp:") ? key.slice(3) : null;
  const prof = spotifyId ? profiles[spotifyId] : null;
  const scUser = ref && ref.scUser;
  const linked = Array.isArray(stored.sc) ? stored.sc : [];
  return {
    key,
    name: (prof && prof.name) || (ref && ref.name) || stored.name || (scUser && scUser.username) || "",
    image: (prof && prof.image) || (ref && ref.image) || (scUser && scUser.avatar) || null,
    spotifyId,
    scAccounts: key.startsWith("sc:") ? (scUser ? [scUser] : [{ id: key.slice(3), urn: `soundcloud:users:${key.slice(3)}` }]) : linked,
    tracks: 0,
    playlists: 0,
    lastAddedAt: 0,
    trackIds: new Set(),
    titles: new Set(),
    favorite: !!stored.favorite,
    hidden: !!stored.hidden,
    tags: stored.tags || [],
    genreOverride: stored.genre || null,
    parent: stored.genre || "",
    subs: ((prof && prof.genres) || []).slice(0, 3),
    link: key.startsWith("sc:") ? "sconly" : linked.length ? "linked" : stored.notOnSc ? "not" : "none",
    lastOpenedAt: stored.lastOpenedAt || 0,
    followers: prof ? prof.followers : scUser && scUser.followers != null ? scUser.followers : null,
    external: true,
  };
}

function LinkMenu({ classes, anchor, onClose, view }) {
  const d = useDisco();
  const [url, setUrl] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState("");
  const submit = async () => {
    setBusy(true);
    setErr("");
    try {
      const user = await d.resolveScProfile(url);
      if (!user) {
        setErr("That isn't a SoundCloud profile.");
        return;
      }
      d.linkAccount(view.key, user, "You");
      onClose();
    } catch (e) {
      setErr("Couldn't reach SoundCloud.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Popover
      open={!!anchor}
      anchorEl={anchor}
      onClose={onClose}
      anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
      transformOrigin={{ vertical: "top", horizontal: "left" }}
    >
      <div className={classes.lm}>
        <form
          className={classes.lmInput}
          onSubmit={(e) => {
            e.preventDefault();
            if (url.trim() && !busy) submit();
          }}
        >
          <input
            autoFocus
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="soundcloud.com/"
            aria-label="SoundCloud profile URL"
          />
          <button className={classes.lmBtn} type="submit" disabled={busy || !url.trim()}>
            {busy ? <CircularProgress size={14} style={{ color: "#fff" }} /> : "Link"}
          </button>
        </form>
        {err && <div className={classes.lmErr}>{err}</div>}
        <MenuItem
          onClick={() => {
            onClose();
            d.openReview(view.key, { search: true });
          }}
        >
          <Search fontSize="small" style={{ marginRight: 10 }} /> Search SoundCloud for “{view.name}”
        </MenuItem>
        <MenuItem
          onClick={() => {
            d.markNotOnSc(view.key);
            onClose();
          }}
        >
          <Block fontSize="small" style={{ marginRight: 10 }} /> Not on SoundCloud
        </MenuItem>
      </div>
    </Popover>
  );
}

function TagEditor({ classes, anchor, onClose, view }) {
  const d = useDisco();
  const [tag, setTag] = React.useState("");
  const add = () => {
    const tg = tag.trim();
    if (!tg || view.tags.includes(tg)) return;
    d.setTags(view.key, [...view.tags, tg]);
    setTag("");
  };
  return (
    <Popover
      open={!!anchor}
      anchorEl={anchor}
      onClose={onClose}
      anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
      transformOrigin={{ vertical: "top", horizontal: "left" }}
    >
      <div className={classes.tagEditor}>
        <div>
          <div className={classes.label}>Genre</div>
          <select
            className={classes.field}
            value={view.genreOverride || ""}
            onChange={(e) => d.setGenre(view.key, e.target.value || null)}
            aria-label="Genre"
          >
            <option value="">Automatic</option>
            {GENRES.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </div>
        <div>
          <div className={classes.label}>Tags</div>
          {view.tags.length > 0 && (
            <div className={classes.tagRow} style={{ marginBottom: 8 }}>
              {view.tags.map((tg) => (
                <span className={classes.tag} key={tg}>
                  {tg}
                  <button
                    aria-label={`Remove ${tg}`}
                    onClick={() => d.setTags(view.key, view.tags.filter((x) => x !== tg))}
                  >
                    <CloseIcon style={{ fontSize: 14 }} />
                  </button>
                </span>
              ))}
            </div>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              add();
            }}
          >
            <input
              className={classes.field}
              value={tag}
              onChange={(e) => setTag(e.target.value)}
              placeholder="Add a tag"
              aria-label="Add a tag"
            />
          </form>
        </div>
      </div>
    </Popover>
  );
}

function ArtistHeader({ classes, view, isPhone, collabs, profiles, onOpenCollab }) {
  const d = useDisco();
  const [linkAnchor, setLinkAnchor] = React.useState(null);
  const [tagAnchor, setTagAnchor] = React.useState(null);
  const [menuAnchor, setMenuAnchor] = React.useState(null);
  const genreLine = [view.parent, ...view.subs].filter(Boolean).join(" · ");
  const reviewN = (d.review.get(view.key) || []).length;
  const stats = view.external
    ? [
        view.followers != null ? `${view.followers.toLocaleString()} followers` : null,
      ].filter(Boolean)
    : null;
  return (
    <div className={classes.ah}>
      <ArtistAvatar name={view.name} image={view.image} size={isPhone ? 72 : 104} style={{ boxShadow: "0 6px 18px rgba(0,0,0,0.4)" }} />
      <div style={{ minWidth: 0 }}>
        <div className={classes.name}>
          <h2>{view.name}</h2>
          <button
            className={cx(classes.iconBtn, view.favorite && classes.starOn)}
            aria-pressed={view.favorite}
            aria-label="Favorite"
            onClick={() => d.toggleFavorite(view.key, view.name)}
          >
            {view.favorite ? <Star style={{ fontSize: 26 }} /> : <StarBorder style={{ fontSize: 26 }} />}
          </button>
          <button className={classes.iconBtn} aria-label="More" onClick={(e) => setMenuAnchor(e.currentTarget)}>
            <MoreVert />
          </button>
        </div>
        <button className={classes.genre} onClick={(e) => setTagAnchor(e.currentTarget)}>
          {genreLine || "Add genre"}
        </button>
        <div className={classes.stats}>
          {view.external ? (
            stats.join(" · ")
          ) : (
            <>
              <b>{view.tracks}</b> in your library · <b>{view.playlists}</b> playlist{view.playlists === 1 ? "" : "s"}
              {view.lastAddedAt ? ` · added ${agoLabel(view.lastAddedAt)}` : ""}
            </>
          )}
        </div>
        <div className={classes.links}>
          {view.spotifyId && (
            <a
              className={classes.src}
              href={`https://open.spotify.com/artist/${view.spotifyId}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              <BrandMark src="sp" /> Spotify
            </a>
          )}
          {view.scAccounts.map((s) => (
            <a
              key={s.id}
              className={classes.src}
              href={s.permalinkUrl || (s.permalink ? `https://soundcloud.com/${s.permalink}` : undefined)}
              target="_blank"
              rel="noopener noreferrer"
            >
              <BrandMark src="sc" /> @{s.permalink || s.username || s.id}
              {s.via && <small>{s.via}</small>}
            </a>
          ))}
          {view.link === "review" && reviewN > 0 ? (
            <button className={cx(classes.src, classes.srcAdd)} onClick={() => d.openReview(view.key)}>
              <BrandMark src="sc" /> Review {reviewN} match{reviewN === 1 ? "" : "es"}
            </button>
          ) : view.link === "not" ? (
            <button className={classes.src} style={{ opacity: 0.75 }} onClick={(e) => setLinkAnchor(e.currentTarget)}>
              <BrandMark src="sc" /> Not on SoundCloud
            </button>
          ) : view.link !== "sconly" && d.scConnected ? (
            <button className={cx(classes.src, classes.srcAdd)} onClick={(e) => setLinkAnchor(e.currentTarget)}>
              <Add style={{ fontSize: 16 }} /> SoundCloud
            </button>
          ) : null}
        </div>
      </div>
      {collabs.length > 0 ? (
        <div className={classes.collab}>
          <div className={classes.collabH}>Collaborators</div>
          <div className={classes.collabs}>
            {collabs.map((c) => (
              <button key={c.id} className={classes.collabBtn} onClick={() => onOpenCollab(c)}>
                <ArtistAvatar name={c.name} image={profiles[c.id] && profiles[c.id].image} size={26} />
                {c.name}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div />
      )}
      <LinkMenu classes={classes} anchor={linkAnchor} onClose={() => setLinkAnchor(null)} view={view} />
      <TagEditor classes={classes} anchor={tagAnchor} onClose={() => setTagAnchor(null)} view={view} />
      <Menu anchorEl={menuAnchor} open={!!menuAnchor} onClose={() => setMenuAnchor(null)}>
        <MenuItem
          onClick={() => {
            d.setHidden(view.key, !view.hidden, view.name);
            setMenuAnchor(null);
          }}
        >
          {view.hidden ? "Unhide artist" : "Hide artist"}
        </MenuItem>
        {view.link === "linked" &&
          view.scAccounts.map((s) => (
            <MenuItem
              key={s.id}
              onClick={() => {
                d.unlinkAccount(view.key, s.id);
                setMenuAnchor(null);
              }}
            >
              Unlink @{s.permalink || s.username || s.id}
            </MenuItem>
          ))}
      </Menu>
    </div>
  );
}

function MultiHeader({ classes, views }) {
  const tracks = views.reduce((n, v) => n + v.tracks, 0);
  return (
    <div className={classes.ah}>
      <div className={classes.stack}>
        {views.slice(0, 5).map((v) => (
          <ArtistAvatar key={v.key} name={v.name} image={v.image} size={72} />
        ))}
      </div>
      <div style={{ minWidth: 0 }}>
        <div className={classes.name}>
          <h2 style={{ fontSize: 26 }}>{views.map((v) => v.name).join(", ")}</h2>
        </div>
        <div className={classes.stats}>
          <b>{tracks}</b> in your library · <b>{views.length}</b> artists
        </div>
      </div>
      <div />
    </div>
  );
}

export function DiscoCrateHost(props) {
  const d = useDisco();
  if (!d || !d.crate) return null;
  return <DiscoCrate key={d.crate.id} crate={d.crate} {...props} />;
}

function DiscoCrate({
  crate,
  token,
  userId,
  updatePlayer,
  onPlaySoundcloud,
  onAddToSet,
  onOpenSet,
  setCount,
  bottomInset,
  hideSets,
}) {
  const classes = useStyles();
  const theme = useTheme();
  const isPhone = useMediaQuery(theme.breakpoints.down("sm"), { noSsr: true });
  const d = useDisco();
  const { analysis, streams, resumeAnalysis } = useScAnalysis();

  React.useEffect(() => {
    if (d.canLoad && d.phase === "idle") d.ensureLoaded();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const views = crate.keys.map(
    (key) => d.viewsByKey.get(key) || externalView(key, crate.refs.get(key), d.stored.get(key) || {}, d.profiles)
  );

  // "New" is measured against your previous visit, so capture it before this
  // visit is recorded.
  const prevOpened = React.useRef(null);
  if (prevOpened.current === null) {
    prevOpened.current = {};
    crate.keys.forEach((k) => (prevOpened.current[k] = (d.stored.get(k) || {}).lastOpenedAt || 0));
  }
  React.useEffect(() => {
    d.markOpened(crate.keys, Object.fromEntries(views.map((v) => [v.key, v.name])));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [parts, setParts] = React.useState({});
  const onData = React.useCallback(
    (key, patch) => setParts((p) => ({ ...p, [key]: { ...(p[key] || {}), ...patch } })),
    []
  );

  // Save each artist's fresh discography once every source has answered.
  const written = React.useRef(new Set());
  React.useEffect(() => {
    Object.entries(parts).forEach(([key, p]) => {
      if (written.current.has(key) || !p.spDone || !p.scDone || !p.editsDone) return;
      if (p.spError || p.scError || p.editsError) return;
      written.current.add(key);
      writeDiscography(key, { sp: pick(p, "sp") || null, sc: pick(p, "sc") || [], edits: pick(p, "edits") || [] });
    });
  }, [parts]);

  const [type, setType] = React.useState("All");
  const [notInLib, setNotInLib] = React.useState(false);
  const [onlyNew, setOnlyNew] = React.useState(false);
  const [showEdits, setShowEdits] = React.useState(false);

  const libSp = d.index ? d.index.libSpotifyIds : null;
  const libSc = d.index ? d.index.libScUrns : null;

  // Every track with what the crate needs to know about it.
  const assembled = React.useMemo(() => {
    const now = Date.now();
    const meta = new Map();
    const spItems = [];
    const features = new Map();
    const own = [];
    const edits = [];
    const seen = new Set();
    views.forEach((v) => {
      const p = parts[v.key];
      const sp = pick(p, "sp");
      const names = [v.name, ...v.scAccounts.map((s) => s.username).filter(Boolean)];
      const since = Math.max(now - RADAR_WINDOW_MS, prevOpened.current[v.key] || 0);
      const isNew = (ms) => ms > since;
      const inTitles = (title) => v.titles && v.titles.has(titleKey(title));
      ((sp && sp.items) || []).forEach((it) => {
        const id = it.track.id;
        if (seen.has(id)) return;
        seen.add(id);
        const al = it.track.album || {};
        const ownAlbum = (al.artists || []).some((a) => a && a.id === v.spotifyId);
        meta.set(id, {
          type: trackType(it.track.name),
          group: !ownAlbum ? "Appears on" : al.album_type === "album" ? "Album" : al.album_type === "compilation" ? "Compilation" : "Single",
          isNew: isNew(itemReleaseMs(it)),
          inLib: !!((libSp && libSp.has(id)) || inTitles(it.track.name)),
        });
        spItems.push(it);
      });
      ((sp && sp.features) || []).forEach((f) => f && features.set(f.id, f));
      // SoundCloud copies of Spotify releases are dropped against the Spotify
      // discography, so uploads wait for it: otherwise copies flash in and get
      // queued for analysis, spending streams on tracks that then disappear.
      if (v.spotifyId && !sp && !(p && p.spDone)) return;
      const scOwn = filterScUploads(pick(p, "sc") || [], (sp && sp.items) || [], names, { hideSets });
      const scMeta = (t, other) => {
        const urn = t.urn || String(t.id);
        const title = scTitleFor(t, names);
        const ms = itemReleaseMs({ __scRaw: t });
        return {
          type: trackType(title),
          group: `@${(t.user && (t.user.permalink || t.user.username)) || ""}`,
          isNew: !other && isNew(ms),
          inLib: !!((libSc && libSc.has(urn)) || (!other && inTitles(title))),
          other,
        };
      };
      scOwn.forEach((t) => {
        const urn = t.urn || String(t.id);
        if (seen.has(urn)) return;
        seen.add(urn);
        meta.set(urn, scMeta(t, false));
        own.push(t);
      });
      (pick(p, "edits") || []).forEach((t) => {
        const urn = t.urn || String(t.id);
        if (seen.has(urn)) return;
        seen.add(urn);
        meta.set(urn, scMeta(t, true));
        edits.push(t);
      });
    });
    return { meta, spItems, features: Array.from(features.values()), own, edits };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [parts, libSp, libSc, hideSets, views.map((v) => `${v.key}:${v.name}:${v.scAccounts.length}:${v.titles ? v.titles.size : 0}`).join("|")]);

  const { meta } = assembled;
  const idOf = (x) => (x.track ? x.track.id : x.urn || String(x.id));
  const base = React.useMemo(
    () => [...assembled.spItems, ...assembled.own, ...(showEdits ? assembled.edits : [])],
    [assembled, showEdits]
  );
  const counts = React.useMemo(() => {
    const c = {};
    base.forEach((x) => {
      const m = meta.get(idOf(x));
      if (m) c[m.type] = (c[m.type] || 0) + 1;
    });
    return c;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base, meta]);
  const newCount = base.filter((x) => (meta.get(idOf(x)) || {}).isNew).length;

  const keep = React.useCallback(
    (x) => {
      const m = meta.get(x.track ? x.track.id : x.urn || String(x.id));
      if (!m) return false;
      if (type !== "All" && m.type !== type) return false;
      if (notInLib && m.inLib) return false;
      if (onlyNew && !m.isNew) return false;
      return true;
    },
    [meta, type, notInLib, onlyNew]
  );
  const spotifyItems = React.useMemo(() => assembled.spItems.filter(keep), [assembled, keep]);
  const scTracks = React.useMemo(
    () => [...assembled.own, ...(showEdits ? assembled.edits : [])].filter(keep),
    [assembled, showEdits, keep]
  );

  const loading = crate.keys.some((k) => {
    const p = parts[k];
    return !p || !p.spDone || !p.scDone || !p.editsDone;
  });

  const rowAdornment = React.useCallback(
    (item) => {
      const m = meta.get(item.track.id);
      if (!m) return null;
      return {
        inline: (
          <span className={classes.adornInline}>
            {m.isNew && <NewBadge />}
            <VersionChip type={m.type} onDark={theme.palette.type === "dark"} />
            {m.inLib && (
              <span title="In your library" style={{ display: "inline-flex" }}>
                <CheckCircle className={classes.inLib} />
              </span>
            )}
          </span>
        ),
        below: <div className={classes.group}>{m.group}</div>,
      };
    },
    [meta, classes, theme.palette.type]
  );

  const solo = views.length === 1 ? views[0] : null;
  const collabs = React.useMemo(() => {
    if (!solo || !solo.spotifyId) return [];
    const sp = pick(parts[solo.key], "sp");
    return collaborators((sp && sp.items) || [], [solo.spotifyId]);
  }, [solo, parts]);

  const scList = scTracks;
  const analyzed = scList.filter((t) => {
    const a = analysis[t.urn || String(t.id)];
    return a && (a.camelot || a.isLikelySet || a.error || a.unavailable);
  }).length;

  const title = `${solo ? solo.name : `${views.length} artists`} · ${base.length} track${base.length === 1 ? "" : "s"}`;
  const typeOptions = TRACK_TYPES.filter((k) => counts[k]);

  const header = (
    <div className={classes.head}>
      {solo ? (
        <ArtistHeader
          classes={classes}
          view={solo}
          isPhone={isPhone}
          collabs={collabs}
          profiles={d.profiles}
          onOpenCollab={(c) =>
            d.openCrate([`sp:${c.id}`], { [`sp:${c.id}`]: { name: c.name, spotifyId: c.id } }, { push: true })
          }
        />
      ) : (
        <MultiHeader classes={classes} views={views} />
      )}
      {(scList.length > 0 || (streams && streams.paused)) && (
        <div className={classes.status}>
          {scList.length > 0 && (
            <span>
              {analyzed < scList.length && !(streams && streams.paused) && (
                <CircularProgress size={11} style={{ color: SC_ORANGE, marginRight: 6, verticalAlign: -1 }} />
              )}
              SoundCloud analysis <b>{analyzed} / {scList.length}</b>
            </span>
          )}
          {streams && (
            <span>
              Streams today
              <span className={classes.meter}>
                <i style={{ width: `${Math.min(100, Math.round((100 * streams.used) / streams.cap))}%` }} />
              </span>
              <b>
                {streams.used.toLocaleString()} / {STREAM_CAP_LABEL(streams.cap)}
              </b>
            </span>
          )}
          {streams && streams.paused && (
            <button className={classes.resume} onClick={resumeAnalysis}>
              Resume
            </button>
          )}
        </div>
      )}
    </div>
  );

  const chip = (on, onClick, children, extra) => (
    <button className={cx(classes.tchip, extra, on && (extra ? classes.togOn : classes.tchipOn))} aria-pressed={on} onClick={onClick}>
      {children}
    </button>
  );
  const toolbarExtra = (
    <div className={classes.chips} role="toolbar" aria-label="Track filters">
      {isPhone ? (
        <label className={classes.typeSel}>
          Type:
          <select value={type} onChange={(e) => setType(e.target.value)} aria-label="Track type">
            <option value="All">All ({base.length})</option>
            {typeOptions.map((k) => (
              <option key={k} value={k}>
                {k} ({counts[k]})
              </option>
            ))}
          </select>
          <ArrowDropDown />
        </label>
      ) : (
        <>
          {chip(type === "All", () => setType("All"), <>All <i>{base.length}</i></>)}
          {typeOptions.map((k) => (
            <React.Fragment key={k}>
              {chip(type === k, () => setType(k), <>{k} <i>{counts[k]}</i></>)}
            </React.Fragment>
          ))}
        </>
      )}
      <span className={classes.sep} />
      {chip(notInLib, () => setNotInLib((v) => !v), "Not in my library", classes.tog)}
      {newCount > 0 && chip(onlyNew, () => setOnlyNew((v) => !v), <>New <i>{newCount}</i></>, classes.tog)}
      {assembled.edits.length > 0 &&
        chip(showEdits, () => setShowEdits((v) => !v), <>Edits &amp; bootlegs by others <i>{assembled.edits.length}</i></>, classes.tog)}
      {loading && <CircularProgress size={16} style={{ color: "rgba(255,255,255,0.7)" }} aria-label="Loading" />}
    </div>
  );

  return (
    <>
      {views.map((v) => (
        <ArtistLoader
          key={v.key}
          artistKey={v.key}
          spotifyId={v.spotifyId}
          scUrns={v.scAccounts.map((s) => s.urn || `soundcloud:users:${s.id}`)}
          name={v.name}
          onData={onData}
        />
      ))}
      <CombinedPlaylist
        open
        onClose={d.closeCrate}
        onBack={crate.back ? d.backCrate : undefined}
        title={title}
        spotifyItems={spotifyItems}
        spotifyFeatures={assembled.features}
        scTracks={scTracks}
        token={token}
        userId={userId}
        updatePlayer={updatePlayer}
        onPlaySoundcloud={onPlaySoundcloud}
        onAddToSet={onAddToSet}
        onOpenSet={onOpenSet}
        setCount={setCount}
        bottomInset={bottomInset}
        headerContent={header}
        toolbarExtra={toolbarExtra}
        rowAdornment={rowAdornment}
        initialSort={{ by: "released", dir: "desc" }}
      />
    </>
  );
}
