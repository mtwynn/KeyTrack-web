import React from "react";
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, LinearProgress, Menu, MenuItem, TextField, makeStyles } from "@material-ui/core";
import MoreVert from "@material-ui/icons/MoreVert";
import PlaylistPlay from "@material-ui/icons/PlaylistPlay";

import { tokens } from "../DiscoSearch/DiscoBits";
import { youtubeId, youtubeThumb } from "../../utils/setsearch/youtube";
import { useSetSearch } from "./SetSearchContext";
import PasteDialog from "./PasteDialog";
import SetCrate from "./SetCrate";

const hue = (s) => {
  let h = 0;
  for (let i = 0; i < (s || "").length; i++) h = (h * 31 + s.charCodeAt(i)) % 360;
  return h;
};

const useStyles = makeStyles((theme) => {
  const t = tokens(theme);
  const btn = { appearance: "none", font: "inherit", cursor: "pointer", border: 0 };
  return {
    root: { textAlign: "left", minWidth: 0, padding: "4px 0 24px" },
    h1: { margin: "0 0 18px", fontSize: 28, fontWeight: 800, color: t.ink },
    importBar: { display: "flex", alignItems: "flex-start", flexWrap: "wrap", gap: 10, marginBottom: 20 },
    link: { flex: "1 1 320px", minWidth: 0 },
    actions: { display: "flex", flexWrap: "wrap", gap: 10, [theme.breakpoints.down("xs")]: { width: "100%" } },
    primary: { ...btn, flexGrow: 1, height: 40, padding: "0 18px", borderRadius: 10, background: t.green, color: t.onGreen, fontWeight: 800, fontSize: 14.5, "&:hover": { background: t.greenD }, "&:disabled": { opacity: 0.5, cursor: "default" } },
    paste: { ...btn, flexGrow: 1, height: 40, padding: "0 16px", borderRadius: 10, border: `1px solid ${t.line}`, background: t.paper, color: t.ink, fontWeight: 700, "&:hover": { background: t.paper2 } },
    note: { color: t.muted, fontSize: 14, margin: "8px 0" },
    retry: { ...btn, marginLeft: 8, background: "transparent", color: t.greenInk, fontWeight: 800 },
    grid: { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 240px), 1fr))", gap: 18 },
    card: {
      position: "relative",
      display: "flex",
      flexDirection: "column",
      minWidth: 0,
      background: t.paper,
      border: `1px solid ${t.line}`,
      borderRadius: 12,
      overflow: "hidden",
      cursor: "pointer",
      boxShadow: t.sh1,
      "&:hover": { boxShadow: t.sh6 },
      "&:focus-visible": { outline: `2px solid ${t.green}`, outlineOffset: 2 },
    },
    thumb: { position: "relative", paddingTop: "56.25%", backgroundSize: "cover", backgroundPosition: "center" },
    thumbIcon: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, display: "grid", placeItems: "center", color: "rgba(255,255,255,0.85)", "& svg": { fontSize: 44 } },
    more: { position: "absolute", top: 6, right: 6, color: "#fff", background: "rgba(0,0,0,0.45)", padding: 6, "&:hover": { background: "rgba(0,0,0,0.65)" } },
    body: { display: "grid", gap: 6, padding: "12px 14px 14px" },
    title: { fontWeight: 800, fontSize: 15, lineHeight: 1.3, color: t.ink, overflowWrap: "anywhere" },
    meta: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, fontSize: 12.5, color: t.muted },
    pill: { background: t.green, color: t.onGreen, borderRadius: 999, padding: "2px 10px", fontWeight: 800 },
    count: { border: `1px solid ${t.line}`, borderRadius: 999, padding: "1px 8px", fontWeight: 700 },
    meter: { height: 6, borderRadius: 3, background: t.paper2, overflow: "hidden", "& i": { display: "block", height: "100%", background: t.green } },
    ml: { display: "flex", justifyContent: "space-between", gap: 8, fontSize: 12, color: t.muted },
    paused: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, fontSize: 12.5, color: t.muted },
    resume: { ...btn, height: 28, padding: "0 12px", borderRadius: 999, background: t.green, color: t.onGreen, fontWeight: 800, fontSize: 12.5, "&:disabled": { opacity: 0.5, cursor: "default" } },
  };
});

function SetCard({ set, running, classes, onOpen, onMenu, onResume }) {
  const c = set.counts || {};
  const thumb = youtubeThumb(set.source && set.source.videoId);
  const h = hue(set.title);
  const style = thumb ? { backgroundImage: `url(${thumb})` } : { background: `linear-gradient(135deg, hsl(${h},50%,42%), hsl(${(h + 50) % 360},55%,22%))` };
  const live = running && running.id === set.id ? running : null;
  const paused = !live && (set.status === "paused" || set.status === "matching");
  return (
    <div className={classes.card} role="button" tabIndex={0} onClick={onOpen} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onOpen())}>
      <div className={classes.thumb} style={style}>
        {!thumb && (
          <span className={classes.thumbIcon}>
            <PlaylistPlay />
          </span>
        )}
      </div>
      <IconButton
        className={classes.more}
        size="small"
        aria-label="Set options"
        onClick={(e) => {
          e.stopPropagation();
          onMenu(e.currentTarget);
        }}
      >
        <MoreVert fontSize="small" />
      </IconButton>
      <div className={classes.body}>
        <div className={classes.title}>{set.title}</div>
        <div className={classes.meta}>
          <span className={classes.pill}>♪ {c.tracks || 0} tracks</span>
          <span>{c.moments || 0} moments</span>
          {!live && !paused && c.check > 0 && <span className={classes.count}>Check {c.check}</span>}
          {!live && !paused && c.notFound > 0 && <span className={classes.count}>Not found {c.notFound}</span>}
        </div>
        {live && (
          <>
            <div className={classes.meter}>
              <i style={{ width: live.total ? `${Math.round((100 * live.done) / live.total)}%` : "0%" }} />
            </div>
            <div className={classes.ml}>
              <span>Matching</span>
              <span>{live.total ? `${live.done} / ${live.total}` : "…"}</span>
            </div>
          </>
        )}
        {paused && (
          <div className={classes.paused}>
            <span>{set.quota ? "Paused: Spotify limit reached" : "Paused"}</span>
            <button
              className={classes.resume}
              disabled={!!running}
              onClick={(e) => {
                e.stopPropagation();
                onResume();
              }}
            >
              Resume
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export default function SetSearch({ token, userId, updatePlayer, onPlaySoundcloud, onAddToSet, onOpenSet, setCount, bottomInset, onPauseAppAudio, appAudioStarts }) {
  const classes = useStyles();
  const ss = useSetSearch();
  const { ensureLoaded } = ss;
  const [link, setLink] = React.useState("");
  const [importMode, setImportMode] = React.useState(null);
  const linkBad = !!link.trim() && !youtubeId(link);
  const [openId, setOpenId] = React.useState(null);
  const [menu, setMenu] = React.useState(null);
  const [renaming, setRenaming] = React.useState(null);
  const [deleting, setDeleting] = React.useState(null);

  React.useEffect(() => {
    ensureLoaded();
  }, [ensureLoaded]);

  const sets = ss.sets || [];
  const open = sets.find((s) => s.id === openId) || null;

  return (
    <div className={classes.root}>
      <h1 className={classes.h1}>Set Search</h1>
      <form
        className={classes.importBar}
        onSubmit={(e) => {
          e.preventDefault();
          if (youtubeId(link) && !ss.running) setImportMode("youtube");
        }}
      >
        <TextField
          id="set-youtube-link"
          className={classes.link}
          label="YouTube link"
          value={link}
          onChange={(e) => setLink(e.target.value)}
          variant="outlined"
          size="small"
          error={linkBad}
          helperText={linkBad ? "Not a YouTube video link" : undefined}
          inputProps={{ maxLength: 300 }}
        />
        <div className={classes.actions}>
          <button className={classes.primary} disabled={!link.trim() || linkBad || !!ss.running}>Import</button>
          <button className={classes.paste} type="button" onClick={() => setImportMode("paste")}>Paste tracklist</button>
        </div>
      </form>
      {ss.loadError && (
        <div className={classes.note}>
          Couldn't load your sets
          <button className={classes.retry} onClick={ss.load}>
            Retry
          </button>
        </div>
      )}
      {ss.sets === null && !ss.loadError && <LinearProgress style={{ margin: "8px 0" }} />}
      {ss.sets && !sets.length && <div className={classes.note}>No sets yet</div>}
      <div className={classes.grid}>
        {sets.map((s) => (
          <SetCard
            key={s.id}
            set={s}
            running={ss.running}
            classes={classes}
            onOpen={() => setOpenId(s.id)}
            onMenu={(anchor) => setMenu({ anchor, set: s })}
            onResume={() => ss.resume(s.id)}
          />
        ))}
      </div>

      <Menu anchorEl={menu && menu.anchor} open={!!menu} onClose={() => setMenu(null)}>
        <MenuItem
          onClick={() => {
            setRenaming({ set: menu.set, title: menu.set.title });
            setMenu(null);
          }}
        >
          Rename
        </MenuItem>
        <MenuItem
          onClick={() => {
            setDeleting(menu.set);
            setMenu(null);
          }}
        >
          Delete
        </MenuItem>
      </Menu>

      <Dialog open={!!renaming} onClose={() => setRenaming(null)} fullWidth maxWidth="xs">
        <DialogTitle>Rename set</DialogTitle>
        <DialogContent>
          <TextField
            id="set-rename-title"
            label="Title"
            value={renaming ? renaming.title : ""}
            onChange={(e) => setRenaming((r) => ({ ...r, title: e.target.value }))}
            fullWidth
            autoFocus
            margin="dense"
            variant="outlined"
            inputProps={{ maxLength: 200 }}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setRenaming(null)}>Cancel</Button>
          <Button
            color="primary"
            disabled={!renaming || !renaming.title.trim()}
            onClick={async () => {
              const r = renaming;
              setRenaming(null);
              await ss.rename(r.set.id, r.title.trim());
            }}
          >
            Save
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={!!deleting} onClose={() => setDeleting(null)} fullWidth maxWidth="xs">
        <DialogTitle>Delete “{deleting ? deleting.title : ""}”?</DialogTitle>
        <DialogActions>
          <Button onClick={() => setDeleting(null)}>Cancel</Button>
          <Button
            style={{ color: "#d32f2f" }}
            onClick={async () => {
              const d = deleting;
              setDeleting(null);
              if (openId === d.id) setOpenId(null);
              await ss.remove(d.id);
            }}
          >
            Delete
          </Button>
        </DialogActions>
      </Dialog>

      {importMode && (
        <PasteDialog
          open
          bottomInset={bottomInset}
          initialLink={linkBad ? "" : link.trim()}
          lookup={importMode === "youtube" ? ss.findTracklist : null}
          onClose={() => setImportMode(null)}
          onImport={async (draft) => {
            await ss.importSet(draft);
            setLink("");
          }}
          scConnected={ss.scConnected}
          busy={!!ss.running}
        />
      )}

      {open && (
        <SetCrate
          key={open.id}
          id={open.id}
          summary={open}
          onClose={() => setOpenId(null)}
          token={token}
          userId={userId}
          updatePlayer={updatePlayer}
          onPlaySoundcloud={onPlaySoundcloud}
          onAddToSet={onAddToSet}
          onOpenSet={onOpenSet}
          setCount={setCount}
          bottomInset={bottomInset}
          onPauseAppAudio={onPauseAppAudio}
          appAudioStarts={appAudioStarts}
        />
      )}
    </div>
  );
}
