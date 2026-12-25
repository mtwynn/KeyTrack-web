import React from "react";
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, TextField, Typography, useMediaQuery, useTheme } from "@material-ui/core";

import { parseTracklist } from "../../utils/setsearch/parse";
import { youtubeId, tracklistChoices } from "../../utils/setsearch/youtube";

const MAX_TEXT = 50000;

const lookupErrors = {
  video_not_found: "YouTube video unavailable",
  youtube_not_configured: "YouTube import isn't configured",
  quota_exceeded: "YouTube quota reached",
  rate_limited: "Too many lookups. Try again in a minute.",
  comments_disabled: "Comments are disabled on this video",
};

export default function PasteDialog({ open, onClose, onImport, scConnected, busy, initialLink = "", lookup, bottomInset = 0 }) {
  const theme = useTheme();
  const phone = useMediaQuery(theme.breakpoints.down("xs"), { noSsr: true });
  const [title, setTitle] = React.useState("");
  const [link, setLink] = React.useState(initialLink);
  const [loading, setLoading] = React.useState(!!lookup);
  const [notice, setNotice] = React.useState("");
  const [choices, setChoices] = React.useState([]);
  const [selected, setSelected] = React.useState(0);
  const [edits, setEdits] = React.useState({});
  const choice = choices[selected];
  const text = edits[selected] ?? choice?.text ?? "";
  const [saving, setSaving] = React.useState(false);
  const [failed, setFailed] = React.useState(false);

  const parsed = React.useMemo(() => (text.trim() ? parseTracklist(text) : null), [text]);
  const tracks = parsed ? parsed.entries.length : 0;
  const linkBad = !!link.trim() && !youtubeId(link);
  const canImport = !!title.trim() && tracks > 0 && !linkBad && !loading && !saving && !busy;

  React.useEffect(() => {
    const videoId = youtubeId(initialLink);
    if (!lookup || !open || !videoId) return undefined;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 25000);
    let closed = false;
    const find = async () => {
      try {
        const video = await lookup(videoId, controller.signal);
        if (closed) return;
        const lists = tracklistChoices(video);
        setTitle(video.title.slice(0, 200));
        setChoices(lists);
        if (video.warning && !(lists.length && video.warning === "comments_disabled")) {
          setNotice(lookupErrors[video.warning] || "Couldn't load all YouTube comments");
        } else if (!lists.length) {
          setNotice("No tracklist found on YouTube");
        }
      } catch (e) {
        if (!closed) setNotice(lookupErrors[e.message] || "Couldn't load the YouTube tracklist");
      } finally {
        clearTimeout(timer);
        if (!closed) setLoading(false);
      }
    };
    find();
    return () => {
      closed = true;
      clearTimeout(timer);
      controller.abort();
    };
  }, [initialLink, lookup, open]);

  const submit = async () => {
    setSaving(true);
    setFailed(false);
    try {
      const draft = { title, link, text };
      if (choice && text === choice.text) draft.kind = choice.kind;
      await onImport(draft);
      onClose();
    } catch (e) {
      console.error("Set Search: couldn't save the set", e);
      setFailed(true);
      setSaving(false);
    }
  };

  let status = null;
  if (parsed && !tracks) status = "No tracks found";
  else if (parsed) status = `${parsed.moments.length} moments · ${tracks} tracks${parsed.timed && !parsed.monotonic ? " · times out of order" : ""}`;

  return (
    <Dialog open={open} onClose={saving ? undefined : onClose} fullScreen={phone} fullWidth maxWidth="md" style={{ bottom: bottomInset }}>
      <DialogTitle>{loading ? "Finding tracklist…" : choice ? "Review tracklist" : "Paste tracklist"}</DialogTitle>
      <DialogContent>
        {notice && <Typography role="status" variant="body2" color="textSecondary">{notice}</Typography>}
        <TextField id="set-paste-title" label="Title" value={title} onChange={(e) => setTitle(e.target.value)} fullWidth margin="dense" variant="outlined" autoFocus={!lookup} disabled={loading || saving} inputProps={{ maxLength: 200 }} />
        <TextField
          id="set-paste-link"
          label="YouTube link"
          value={link}
          disabled={loading || saving}
          InputProps={{ readOnly: !!choice }}
          onChange={(e) => setLink(e.target.value)}
          fullWidth
          margin="dense"
          variant="outlined"
          error={linkBad}
          helperText={linkBad ? "Not a YouTube video link" : undefined}
          inputProps={{ maxLength: 300 }}
        />
        {choices.length > 1 && (
          <TextField
            id="set-tracklist-source"
            select
            SelectProps={{ native: true }}
            label="Tracklist source"
            value={selected}
            onChange={(e) => setSelected(Number(e.target.value))}
            fullWidth
            margin="dense"
            variant="outlined"
            disabled={saving}
          >
            {choices.map((c, i) => (
              <option key={i} value={i}>
                {c.kind === "description" ? "Description" : `Comment ${i + 1} · ${c.likes} likes`} · {c.moments} moments
              </option>
            ))}
          </TextField>
        )}
        <TextField
          id="set-paste-tracklist"
          label="Tracklist"
          value={text}
          onChange={(e) => setEdits({ ...edits, [selected]: e.target.value })}
          disabled={loading || saving}
          fullWidth
          margin="dense"
          variant="outlined"
          multiline
          rows={10}
          rowsMax={18}
          inputProps={{ maxLength: MAX_TEXT }}
        />
        {status && (
          <Typography variant="body2" style={{ marginTop: 8, fontWeight: 600 }}>
            {status}
          </Typography>
        )}
        {!scConnected && (
          <Typography variant="body2" color="textSecondary" style={{ marginTop: 4 }}>
            Spotify only: SoundCloud isn't connected
          </Typography>
        )}
        {busy && (
          <Typography variant="body2" color="textSecondary" style={{ marginTop: 4 }}>
            Another set is still matching
          </Typography>
        )}
        {failed && (
          <Typography variant="body2" color="error" style={{ marginTop: 4 }}>
            Couldn't save the set. Try again.
          </Typography>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={saving}>
          Cancel
        </Button>
        <Button color="primary" variant="contained" disableElevation onClick={submit} disabled={!canImport}>
          Import
        </Button>
      </DialogActions>
    </Dialog>
  );
}
