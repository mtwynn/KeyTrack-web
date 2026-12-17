// The link review queue: SoundCloud accounts that might belong to a Spotify
// artist but weren't certain enough to link on their own.

import React from "react";
import { CircularProgress, Dialog, makeStyles, useMediaQuery, useTheme } from "@material-ui/core";
import { ArrowBack, Assignment as ContentPaste, Block, Link as LinkIcon, Search } from "@material-ui/icons";

import { useDisco } from "./DiscoContext";
import { ArtistAvatar, BrandMark, SC_ORANGE, tokens } from "./DiscoBits";
import { compactCount } from "../../utils/disco/artistModel";
import { evidenceLabels, userMatchesName } from "../../utils/disco/linking";

const useStyles = makeStyles((theme) => {
  const t = tokens(theme);
  const phone = "@media (max-width: 760px)";
  const btn = {
    font: "inherit",
    cursor: "pointer",
    display: "inline-flex",
    alignItems: "center",
    gap: 6,
    height: 30,
    padding: "0 10px",
    fontSize: 13,
    borderRadius: 8,
    border: `1px solid ${t.line}`,
    background: t.paper,
    color: t.ink,
    fontWeight: 600,
    whiteSpace: "nowrap",
    "&:hover": { background: t.hover },
    "&:focus-visible": { outline: `2px solid ${t.green}`, outlineOffset: 2 },
    "& svg": { fontSize: 17 },
  };
  return {
    paper: { background: t.bg },
    head: {
      position: "sticky",
      top: 0,
      zIndex: 2,
      display: "flex",
      alignItems: "center",
      gap: 12,
      height: 64,
      padding: "0 24px",
      background: t.paper,
      boxShadow: `0 1px 0 ${t.line2}`,
      [phone]: { padding: "0 12px" },
      "& h2": { margin: 0, fontSize: 20, fontWeight: 700 },
    },
    back: { ...btn, width: 40, height: 40, padding: 0, justifyContent: "center", borderRadius: "50%", border: 0, background: "transparent" },
    cnt: {
      minWidth: 26,
      height: 22,
      borderRadius: 11,
      background: SC_ORANGE,
      color: "#fff",
      fontSize: 12.5,
      fontWeight: 700,
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      padding: "0 7px",
    },
    wrap: {
      maxWidth: 1040,
      margin: "0 auto",
      padding: "20px 16px 120px",
      display: "grid",
      gap: 12,
      [phone]: { padding: "12px 10px 110px" },
    },
    card: {
      background: t.paper,
      border: `1px solid ${t.line}`,
      borderRadius: 14,
      display: "grid",
      gridTemplateColumns: "250px minmax(0, 1fr)",
      overflow: "hidden",
      transition: "opacity 0.25s, transform 0.25s",
      [phone]: { gridTemplateColumns: "minmax(0, 1fr)" },
    },
    gone: { opacity: 0, transform: "translateX(24px)" },
    who: {
      padding: 16,
      display: "flex",
      flexDirection: "column",
      gap: 10,
      borderRight: `1px solid ${t.line2}`,
      background: t.paper2,
      minWidth: 0,
      [phone]: {
        borderRight: 0,
        borderBottom: `1px solid ${t.line2}`,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        padding: 12,
      },
      "& b": { fontSize: 16, display: "block" },
    },
    top: { display: "flex", alignItems: "center", gap: 12, minWidth: 0 },
    m: { fontSize: 12.5, color: t.muted },
    sp: { display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12.5, color: t.muted, whiteSpace: "nowrap" },
    cands: { padding: 8, display: "grid", gap: 4, alignContent: "start" },
    cand: {
      display: "grid",
      gridTemplateColumns: "20px 44px minmax(0, 1fr)",
      alignItems: "center",
      gap: 12,
      padding: 10,
      borderRadius: 10,
      cursor: "pointer",
      border: "1px solid transparent",
      "&:hover": { background: t.hover },
      "& input": { accentColor: SC_ORANGE, width: 16, height: 16, margin: 0 },
    },
    candOn: { borderColor: SC_ORANGE, background: "rgba(255,85,0,0.05)" },
    n: { fontWeight: 700, overflowWrap: "anywhere", "& small": { fontWeight: 500, color: t.muted, marginLeft: 6 } },
    ev: {
      display: "flex",
      flexWrap: "wrap",
      gap: 5,
      marginTop: 5,
      "& span": {
        fontSize: 11.5,
        height: 20,
        padding: "0 7px",
        borderRadius: 5,
        background: t.paper2,
        border: `1px solid ${t.line2}`,
        display: "inline-flex",
        alignItems: "center",
      },
    },
    act: { display: "flex", flexWrap: "wrap", gap: 6, padding: "4px 10px 12px" },
    btn,
    primary: { background: SC_ORANGE, borderColor: SC_ORANGE, color: "#fff", "&:hover": { background: "#e64d00" } },
    ghost: { borderColor: "transparent", background: "transparent" },
    extra: {
      display: "flex",
      gap: 6,
      padding: "0 10px 12px",
      "& input": {
        flex: 1,
        minWidth: 0,
        height: 34,
        border: `1px solid ${t.line}`,
        borderRadius: 8,
        padding: "0 10px",
        background: t.paper,
        color: t.ink,
        font: "inherit",
      },
    },
    err: { color: theme.palette.error.main, fontSize: 12.5, padding: "0 10px 10px" },
    none: { color: t.muted, fontSize: 13, padding: "10px 12px" },
    done: { textAlign: "center", padding: "56px 16px", color: t.muted, "& b": { display: "block", color: t.ink, fontSize: 18, marginBottom: 4 } },
  };
});

const cx = (...names) => names.filter(Boolean).join(" ");

function ReviewCard({ classes, item, startSearch, onGone }) {
  const d = useDisco();
  const [picked, setPicked] = React.useState(0);
  const [extra, setExtra] = React.useState(startSearch ? "search" : null);
  const [input, setInput] = React.useState(startSearch ? item.name : "");
  const [found, setFound] = React.useState(null);
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState("");
  const [leaving, setLeaving] = React.useState(false);

  const cands = React.useMemo(() => {
    const list = [...(item.cands || [])];
    (found || []).forEach((user) => {
      if (list.some((c) => String(c.user.id) === String(user.id))) return;
      list.push({ user, evidence: userMatchesName(user, item.name) ? ["exactName"] : [] });
    });
    return list;
  }, [item, found]);
  const chosen = cands[Math.min(picked, Math.max(0, cands.length - 1))];

  const finish = (fn) => {
    setLeaving(true);
    setTimeout(() => {
      fn();
      onGone(item.key);
    }, 230);
  };

  const runSearch = async (q) => {
    setBusy(true);
    setErr("");
    try {
      const users = await d.searchScUsers(q);
      setFound(users);
      if (!users.length) setErr("No SoundCloud accounts found.");
    } catch (e) {
      setErr("Couldn't reach SoundCloud.");
    } finally {
      setBusy(false);
    }
  };
  React.useEffect(() => {
    if (startSearch && item.name) runSearch(item.name);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const paste = async () => {
    setBusy(true);
    setErr("");
    try {
      const user = await d.resolveScProfile(input);
      if (!user) setErr("That isn't a SoundCloud profile.");
      else finish(() => d.linkAccount(item.key, user, "You"));
    } catch (e) {
      setErr("Couldn't reach SoundCloud.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <article className={cx(classes.card, leaving && classes.gone)} aria-label={item.name}>
      <div className={classes.who}>
        <div className={classes.top}>
          <ArtistAvatar name={item.name} image={item.image} size={56} />
          <div style={{ minWidth: 0 }}>
            <b>{item.name}</b>
            <div className={classes.m}>
              {[item.parent, item.tracks ? `${item.tracks} tracks in your library` : null].filter(Boolean).join(" · ")}
            </div>
          </div>
        </div>
        <span className={classes.sp}>
          <BrandMark src="sp" /> Spotify artist
        </span>
      </div>
      <div style={{ minWidth: 0 }}>
        {cands.length > 0 ? (
          <div className={classes.cands} role="radiogroup" aria-label={`SoundCloud matches for ${item.name}`}>
            {cands.map((c, i) => {
              const on = c === chosen;
              const meta = [
                c.user.followers != null ? `${compactCount(c.user.followers)} followers` : null,
                c.user.uploads != null ? `${c.user.uploads} uploads` : null,
              ].filter(Boolean);
              return (
                <label key={c.user.id} className={cx(classes.cand, on && classes.candOn)}>
                  <input type="radio" name={`rv-${item.key}`} checked={on} onChange={() => setPicked(i)} />
                  <ArtistAvatar name={c.user.username} image={c.user.avatar} size={44} />
                  <div style={{ minWidth: 0 }}>
                    <div className={classes.n}>
                      {c.user.username}
                      <small>@{c.user.permalink || c.user.id}</small>
                    </div>
                    {meta.length > 0 && <div className={classes.m}>{meta.join(" · ")}</div>}
                    {evidenceLabels(c.evidence).length > 0 && (
                      <div className={classes.ev}>
                        {evidenceLabels(c.evidence).map((e) => (
                          <span key={e}>{e}</span>
                        ))}
                      </div>
                    )}
                  </div>
                </label>
              );
            })}
          </div>
        ) : (
          <div className={classes.none}>{busy ? "Searching SoundCloud…" : "No matches yet."}</div>
        )}
        <div className={classes.act}>
          {chosen && (
            <button
              className={cx(classes.btn, classes.primary)}
              onClick={() => finish(() => d.linkAccount(item.key, chosen.user, "You"))}
            >
              <LinkIcon /> Link @{chosen.user.permalink || chosen.user.username}
            </button>
          )}
          {(item.cands || []).length > 0 && (
            <button
              className={classes.btn}
              onClick={() => finish(() => d.dismissCandidates(item.key, item.cands.map((c) => c.user.id)))}
            >
              None of these
            </button>
          )}
          <button
            className={cx(classes.btn, classes.ghost)}
            aria-pressed={extra === "paste"}
            onClick={() => {
              setExtra(extra === "paste" ? null : "paste");
              setInput("");
              setErr("");
            }}
          >
            <ContentPaste /> Paste URL
          </button>
          <button
            className={cx(classes.btn, classes.ghost)}
            aria-pressed={extra === "search"}
            onClick={() => {
              setExtra(extra === "search" ? null : "search");
              setInput(item.name);
              setErr("");
            }}
          >
            <Search /> Search
          </button>
          <button className={cx(classes.btn, classes.ghost)} onClick={() => finish(() => d.markNotOnSc(item.key))}>
            <Block /> Not on SoundCloud
          </button>
        </div>
        {extra && (
          <form
            className={classes.extra}
            onSubmit={(e) => {
              e.preventDefault();
              if (!input.trim() || busy) return;
              if (extra === "paste") paste();
              else runSearch(input);
            }}
          >
            <input
              autoFocus
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={extra === "paste" ? "soundcloud.com/" : "Search SoundCloud"}
              aria-label={extra === "paste" ? "SoundCloud profile URL" : "Search SoundCloud"}
            />
            <button className={cx(classes.btn, classes.primary)} type="submit" disabled={busy || !input.trim()}>
              {busy ? <CircularProgress size={14} style={{ color: "#fff" }} /> : extra === "paste" ? "Link" : "Search"}
            </button>
          </form>
        )}
        {err && <div className={classes.err}>{err}</div>}
      </div>
    </article>
  );
}

export function DiscoReviewHost() {
  const d = useDisco();
  const classes = useStyles();
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down("xl"), { noSsr: true });
  const [gone, setGone] = React.useState(() => new Set());
  const open = !!(d && d.reviewOpen);
  React.useEffect(() => {
    if (!open) setGone(new Set());
  }, [open]);
  if (!d) return null;

  const only = open ? d.reviewOpen.only : null;
  const startSearch = open && !!d.reviewOpen.search;
  const itemFor = (key) => {
    const v = d.viewsByKey.get(key);
    const cands = d.review.get(key) || [];
    const stored = d.stored.get(key) || {};
    return {
      key,
      name: (v && v.name) || stored.name || (cands[0] && cands[0].artist) || "",
      image: v ? v.image : null,
      parent: v ? v.parent : "",
      tracks: v ? v.tracks : 0,
      cands,
    };
  };
  let items = Array.from(d.review.keys())
    .filter((k) => !(d.viewsByKey.get(k) || {}).hidden)
    .map(itemFor)
    .sort((a, b) => b.tracks - a.tracks);
  const total = items.length;
  if (only) items = items.some((i) => i.key === only) ? items.filter((i) => i.key === only) : [itemFor(only)];
  items = items.filter((i) => !gone.has(i.key));
  const linked = d.views.filter((v) => v.link === "linked").length;

  return (
    <Dialog
      fullScreen={fullScreen}
      open={open}
      onClose={d.closeReview}
      PaperProps={{ className: classes.paper }}
      aria-label="Review links"
    >
      <div className={classes.head}>
        <button className={classes.back} onClick={d.closeReview} aria-label="Back">
          <ArrowBack />
        </button>
        <h2>Review links</h2>
        {!only && total > 0 && <span className={classes.cnt}>{total}</span>}
      </div>
      <div className={classes.wrap}>
        {items.length ? (
          items.map((item) => (
            <ReviewCard
              key={item.key}
              classes={classes}
              item={item}
              startSearch={startSearch && item.key === only}
              onGone={(key) => setGone((prev) => new Set(prev).add(key))}
            />
          ))
        ) : (
          <div className={classes.done}>
            <b>{only ? "Linked" : "All caught up"}</b>
            {linked} artist{linked === 1 ? "" : "s"} linked to SoundCloud
          </div>
        )}
      </div>
    </Dialog>
  );
}
