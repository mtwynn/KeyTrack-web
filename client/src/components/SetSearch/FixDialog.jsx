import React from "react";
import { Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, TextField, Typography, makeStyles, useMediaQuery, useTheme } from "@material-ui/core";
import PlayArrow from "@material-ui/icons/PlayArrow";

import { SpotifyIcon, SoundcloudIcon } from "../BrandIcons";
import { trackLink } from "../../utils/setsearch/fix";

const cx = (...names) => names.filter(Boolean).join(" ");

const useStyles = makeStyles((theme) => {
  const dark = theme.palette.type === "dark";
  return {
    played: { display: "flex", flexWrap: "wrap", alignItems: "baseline", gap: "2px 10px", fontWeight: 700, overflowWrap: "anywhere", marginBottom: 8 },
    ts: { fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", fontWeight: 800, color: dark ? "#3be07a" : "#15803d" },
    // Titles wrap, since the version is often at the end; on narrow screens
    // the buttons move under them.
    row: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "6px 10px", padding: "10px 0", borderTop: `1px solid ${theme.palette.divider}` },
    // App.css shadows every img.
    art: { width: 40, height: 40, borderRadius: 4, flex: "none", objectFit: "cover", filter: "none", background: theme.palette.action.selected },
    text: { flex: "1 1 220px", minWidth: 0 },
    title: { fontWeight: 700, overflowWrap: "anywhere" },
    by: { fontSize: 13, color: theme.palette.text.secondary, overflowWrap: "anywhere" },
    controls: { flex: "none", marginLeft: "auto", display: "flex", alignItems: "center", gap: 10 },
    source: { flex: "none", display: "inline-flex" },
    status: { flex: "none", fontSize: 11, fontWeight: 700, borderRadius: 999, padding: "1px 8px", border: "1px solid", whiteSpace: "nowrap" },
    check: dark ? { color: "#60a5fa", borderColor: "rgba(96,165,250,0.45)" } : { color: "#2563eb", borderColor: "rgba(37,99,235,0.45)" },
    matched: { color: dark ? "#3be07a" : "#15803d", borderColor: "rgba(30,215,96,0.5)" },
    action: { flex: "none", textTransform: "none", fontWeight: 700 },
    link: { marginTop: 16 },
  };
});

// A stored track's cover, title and artist, Spotify or SoundCloud.
const viewOf = ({ source, track }) =>
  source === "spotify"
    ? { title: track.name || "", by: (track.artists || []).map((a) => a.name).join(", "), image: track.image || null }
    : { title: track.title || "", by: (track.user && track.user.username) || "", image: track.artwork_url || null };

function Candidate({ choice, status, action, onPlay, classes }) {
  const v = viewOf(choice);
  const Icon = choice.source === "spotify" ? SpotifyIcon : SoundcloudIcon;
  return (
    <div className={classes.row}>
      {v.image ? <img className={classes.art} src={v.image} alt="" /> : <span className={classes.art} />}
      <div className={classes.text}>
        <div className={classes.title}>{v.title}</div>
        <div className={classes.by}>{v.by}</div>
      </div>
      <div className={classes.controls}>
        {status}
        <span className={classes.source}>
          <Icon size={16} color={choice.source === "spotify" ? "#1ED760" : "#ff5500"} />
        </span>
        {onPlay && (
          <IconButton size="small" aria-label={`Play ${v.title}`} onClick={() => onPlay(choice)}>
            <PlayArrow fontSize="small" />
          </IconButton>
        )}
        {action}
      </div>
    </div>
  );
}

/**
 * Change a set crate track's match: keep a Check, take a runner-up, paste the
 * right track's Spotify or SoundCloud link, or remove a wrong match.
 * `onFix(choice)` saves ({ source, track, score }, or null to remove);
 * `onResolve(link)` looks a link up.
 */
export default function FixDialog({ entry, ts, scConnected, onFix, onResolve, onPlay, onClose }) {
  const classes = useStyles();
  const theme = useTheme();
  const phone = useMediaQuery(theme.breakpoints.down("xs"), { noSsr: true });
  const [text, setText] = React.useState("");
  const [found, setFound] = React.useState(null);
  const [lookup, setLookup] = React.useState("idle");
  const [saving, setSaving] = React.useState(false);
  const [failed, setFailed] = React.useState(false);

  const match = entry.match || {};
  const current = match.track ? { source: match.source, track: match.track, score: match.score } : null;
  const isCheck = match.status === "check";
  const alts = isCheck ? match.alts || [] : [];
  const link = React.useMemo(() => trackLink(text), [text]);
  const scMissing = !!link && link.source === "soundcloud" && !scConnected;

  // Look the pasted link up once typing stops; a newer link wins.
  React.useEffect(() => {
    setFound(null);
    if (!link || scMissing) {
      setLookup("idle");
      return undefined;
    }
    let off = false;
    setLookup("busy");
    const timer = setTimeout(() => {
      onResolve(link)
        .then((r) => {
          if (off) return;
          setFound(r);
          setLookup(r ? "idle" : "missing");
        })
        .catch(() => !off && setLookup("missing"));
    }, 300);
    return () => {
      off = true;
      clearTimeout(timer);
    };
  }, [link, scMissing, onResolve]);

  const save = async (choice) => {
    setSaving(true);
    setFailed(false);
    try {
      await onFix(choice);
      onClose();
    } catch (e) {
      console.error("Set Search: couldn't save the change", e);
      setFailed(true);
      setSaving(false);
    }
  };

  let linkError = null;
  if (text.trim() && !link) linkError = "Not a Spotify or SoundCloud track link";
  else if (scMissing) linkError = "SoundCloud isn't connected";
  else if (lookup === "missing") linkError = "Couldn't find that track";

  const who = [entry.artists.join(", "), entry.featured && entry.featured.length ? `ft. ${entry.featured.join(", ")}` : ""].filter(Boolean).join(" ");
  const use = (choice, primary) => (
    <Button
      className={classes.action}
      size="small"
      variant={primary ? "contained" : "outlined"}
      color={primary ? "primary" : "default"}
      disableElevation
      disabled={saving}
      aria-label={`Use ${viewOf(choice).title}`}
      onClick={() => save(choice)}
    >
      Use
    </Button>
  );

  return (
    <Dialog open onClose={saving ? undefined : onClose} fullScreen={phone} fullWidth maxWidth="sm" aria-labelledby="set-fix-title">
      <DialogTitle id="set-fix-title">Change track</DialogTitle>
      <DialogContent>
        <div className={classes.played}>
          {ts && <span className={classes.ts}>{ts}</span>}
          <span>{who ? `${who} - ${entry.listed || entry.title}` : entry.listed || entry.title}</span>
        </div>
        {current && (
          <Candidate
            choice={current}
            classes={classes}
            onPlay={onPlay}
            status={<span className={cx(classes.status, isCheck ? classes.check : classes.matched)}>{isCheck ? "Check" : "Matched"}</span>}
            action={
              isCheck ? (
                <Button className={classes.action} size="small" variant="outlined" disabled={saving} onClick={() => save(current)}>
                  Keep
                </Button>
              ) : null
            }
          />
        )}
        {alts.map((a) => (
          <Candidate key={`${a.source}:${a.track.urn || a.track.id}`} choice={a} classes={classes} onPlay={onPlay} action={use(a)} />
        ))}
        <TextField
          id="set-fix-link"
          className={classes.link}
          label="Spotify or SoundCloud link"
          value={text}
          onChange={(e) => setText(e.target.value)}
          fullWidth
          margin="dense"
          variant="outlined"
          error={!!linkError}
          helperText={linkError || undefined}
          inputProps={{ maxLength: 500 }}
          InputProps={{ endAdornment: lookup === "busy" ? <CircularProgress size={18} style={{ color: "#1ED760" }} /> : null }}
        />
        {found && <Candidate choice={found} classes={classes} onPlay={onPlay} action={use(found, true)} />}
        {failed && (
          <Typography variant="body2" color="error" style={{ marginTop: 8 }}>
            Couldn't save. Try again.
          </Typography>
        )}
      </DialogContent>
      <DialogActions>
        {current && (
          <Button onClick={() => save(null)} disabled={saving}>
            Remove match
          </Button>
        )}
        <span style={{ flex: 1 }} />
        <Button onClick={onClose} disabled={saving}>
          Close
        </Button>
      </DialogActions>
    </Dialog>
  );
}
