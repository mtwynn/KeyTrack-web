import React from "react";
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, TextField, Typography, useMediaQuery, useTheme } from "@material-ui/core";

import { parseTracklist } from "../../utils/setsearch/parse";
import { youtubeId } from "../../utils/setsearch/youtube";

const MAX_TEXT = 50000;

export default function PasteDialog({ open, onClose, onImport, scConnected, busy }) {
  const theme = useTheme();
  const phone = useMediaQuery(theme.breakpoints.down("xs"), { noSsr: true });
  const [title, setTitle] = React.useState("");
  const [link, setLink] = React.useState("");
  const [text, setText] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [failed, setFailed] = React.useState(false);

  const parsed = React.useMemo(() => (text.trim() ? parseTracklist(text) : null), [text]);
  const tracks = parsed ? parsed.entries.length : 0;
  const linkBad = !!link.trim() && !youtubeId(link);
  const canImport = !!title.trim() && tracks > 0 && !linkBad && !saving && !busy;

  const submit = async () => {
    setSaving(true);
    setFailed(false);
    try {
      await onImport({ title, link, text });
      setTitle("");
      setLink("");
      setText("");
      onClose();
    } catch (e) {
      console.error("Set Search: couldn't save the set", e);
      setFailed(true);
    } finally {
      setSaving(false);
    }
  };

  let status = null;
  if (parsed && !tracks) status = "No tracks found";
  else if (parsed) status = `${parsed.moments.length} moments · ${tracks} tracks${parsed.timed && !parsed.monotonic ? " · times out of order" : ""}`;

  return (
    <Dialog open={open} onClose={saving ? undefined : onClose} fullScreen={phone} fullWidth maxWidth="md">
      <DialogTitle>Paste tracklist</DialogTitle>
      <DialogContent>
        <TextField id="set-paste-title" label="Title" value={title} onChange={(e) => setTitle(e.target.value)} fullWidth margin="dense" variant="outlined" autoFocus inputProps={{ maxLength: 200 }} />
        <TextField
          id="set-paste-link"
          label="YouTube link"
          value={link}
          onChange={(e) => setLink(e.target.value)}
          fullWidth
          margin="dense"
          variant="outlined"
          error={linkBad}
          helperText={linkBad ? "Not a YouTube video link" : undefined}
          inputProps={{ maxLength: 300 }}
        />
        <TextField
          id="set-paste-tracklist"
          label="Tracklist"
          value={text}
          onChange={(e) => setText(e.target.value)}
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
