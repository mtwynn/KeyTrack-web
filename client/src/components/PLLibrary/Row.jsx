import React from "react";
import {
  Avatar,
  TableCell,
  TableRow,
  IconButton,
  CircularProgress,
  Tooltip,
} from "@material-ui/core";
import PlaylistAddIcon from "@material-ui/icons/PlaylistAdd";
import MusicNoteIcon from "@material-ui/icons/MusicNote";

import KeyMap from "../../utils/KeyMap";
import { camelotColor, harmonicRelation } from "../../utils/harmonic";
import { formatReleaseDate } from "../../utils/release";
import { SpotifyIcon, SoundcloudIcon } from "../BrandIcons";
import BpmOverride from "./BpmOverride";
import TrackEditor from "./TrackEditor";
import ArtistNames from "../DiscoSearch/ArtistNames";

let Row = (props) => {
  const { item } = props;
  // Extra track details a crate can add next to and under the title.
  const adorn = props.rowAdornment ? props.rowAdornment(item, props.adornCtx) : null;
  // Set crates: unmatched and ID rows are placeholders with nothing to play.
  const placeholder = item.__source === "none";

  // Key/Camelot info for this track, computed once. Spotify's audio-features
  // `key` can be -1 (no key detected), so KeyMap[key] may be undefined — guard
  // it so such a track renders as "N/A" instead of crashing the whole table.
  const trackKey = props.getKey(item.track.id);
  const keyInfo = trackKey && KeyMap[trackKey.key] ? KeyMap[trackKey.key] : null;
  const camelot = keyInfo ? keyInfo.camelot[trackKey.mode] : null;
  const keyColor = camelot ? camelotColor(camelot) : null;

  // Label for the single key column, rendered in the selected notation. On
  // mobile (no separate Quality column) the musical key includes Maj/Min.
  let keyLabel = null;
  if (keyInfo) {
    if (props.wheel === "Camelot") {
      keyLabel = camelot;
    } else if (props.wheel === "Open") {
      keyLabel = keyInfo.open[trackKey.mode];
    } else {
      keyLabel = `${keyInfo.key}${
        props.isMobile ? (trackKey.mode === 1 ? " Maj" : " Min") : ""
      }`;
    }
  }

  // Harmonic-mixing highlight relative to the anchored track (if any).
  const isAnchor = props.harmonicAnchorId === item.track.id;
  const relation = harmonicRelation(
    props.harmonicAnchorCamelot,
    camelot,
    isAnchor
  );

  const rowStyle = { cursor: placeholder ? "default" : "pointer", ...(adorn && adorn.rowStyle) };
  if (relation === "incompatible") rowStyle.opacity = 0.4;
  if (relation === "compatible")
    rowStyle.backgroundColor = "rgba(30, 215, 96, 0.12)";
  if (relation === "anchor") {
    rowStyle.backgroundColor = "rgba(30, 215, 96, 0.2)";
    rowStyle.boxShadow = `inset 3px 0 0 ${keyColor ? keyColor.bg : "#1ED760"}`;
  }

  // A colored, clickable pill for a key value. Clicking anchors this track so
  // its harmonic matches light up across the table.
  const keyChip = (label) => (
    <span
      className="kt-key"
      onClick={(e) => {
        e.stopPropagation();
        if (props.onToggleAnchor) props.onToggleAnchor(item);
      }}
      title="Click to highlight harmonic matches"
      style={
        keyColor
          ? {
              backgroundColor: keyColor.bg,
              color: keyColor.text,
              padding: "3px 10px",
              borderRadius: "12px",
              fontWeight: 600,
              cursor: "pointer",
              display: "inline-block",
              whiteSpace: "nowrap",
            }
          : {}
      }
    >
      {label}
    </span>
  );

  // SoundCloud tracks can be added to sets too now (key + BPM only, no energy),
  // so the add button shows for every source. `isSoundcloud` still drives the
  // cover source badge below.
  const isSoundcloud = item.__source === "soundcloud";
  const addButton = placeholder ? null : (
    <IconButton
      aria-label="add to set"
      size="small"
      title="Add to set"
      onClick={(e) => {
        e.stopPropagation();
        if (props.onAddToSet) props.onAddToSet(item);
      }}
    >
      <PlaylistAddIcon fontSize="small" />
    </IconButton>
  );

  // A tiny brand badge pinned to a cover's bottom-right corner. Only rendered in
  // the combined view (item.__source set) — Spotify-only rows get nothing, so
  // their cover Avatars are byte-for-byte unchanged.
  const sourceBadge = !item.__source || placeholder ? null : isSoundcloud ? (
    <a
      href={item.__scRaw ? item.__scRaw.permalink_url : undefined}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e) => e.stopPropagation()}
      title="Open on SoundCloud"
      className="kt-src"
      style={{
        position: "absolute",
        right: -3,
        bottom: -3,
        width: 16,
        height: 16,
        borderRadius: "50%",
        backgroundColor: "#ff5500",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        boxShadow: "0 0 0 1.5px #fff",
      }}
    >
      <SoundcloudIcon size={10} color="#fff" />
    </a>
  ) : (
    <span
      title="Spotify"
      className="kt-src"
      style={{
        position: "absolute",
        right: -3,
        bottom: -3,
        width: 16,
        height: 16,
        borderRadius: "50%",
        backgroundColor: "#1ED760",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        boxShadow: "0 0 0 1.5px #fff",
        pointerEvents: "none",
      }}
    >
      <SpotifyIcon size={10} color="#fff" />
    </span>
  );

  // Wrap an Avatar so the source badge can sit in its corner. Without a badge
  // (Spotify-only rows) the Avatar is returned as-is — no wrapper, no change.
  const withBadge = (avatar, wrapperStyle) =>
    sourceBadge ? (
      <div style={{ position: "relative", display: "inline-flex", ...wrapperStyle }}>
        {avatar}
        {sourceBadge}
      </div>
    ) : (
      avatar
    );

  return (
    <TableRow
      key={item.track.id}
      hover
      style={rowStyle}
      data-rowkey={item.__rowKey}
      onClick={(event) => props.handleRowClick(event, item)}
    >
      {props.leadCell && (
        <TableCell style={adorn && adorn.leadStyle}>{adorn && adorn.lead}</TableCell>
      )}
      {!props.isMobile && (
        <TableCell style={adorn && adorn.action ? { whiteSpace: "nowrap", textAlign: "right" } : undefined}>
          {addButton}
          {adorn && adorn.action}
        </TableCell>
      )}
      {!props.isMobile && (
        <TableCell>
          {withBadge(
            <Avatar
              variant="square"
              src={
                item.track.album.images[0]
                  ? item.track.album.images[0].url
                  : null
              }
            ></Avatar>
          )}
        </TableCell>
      )}
      <TableCell>
        {props.isMobile && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              marginBottom: "4px",
            }}
          >
            {withBadge(
              <Avatar
                variant="square"
                src={
                  item.track.album.images[0]
                    ? item.track.album.images[0].url
                    : null
                }
                style={{ width: 40, height: 40 }}
              ></Avatar>
            )}
            {addButton}
            {adorn && adorn.action}
            {adorn && adorn.corner && <span style={{ marginLeft: "auto" }}>{adorn.corner}</span>}
          </div>
        )}
        <div style={{ fontWeight: "bold", ...(adorn && adorn.titleStyle) }}>
          {adorn && adorn.before}
          {item.track.name}
          {adorn && adorn.inline}
        </div>
        {adorn && adorn.below}
        {props.isMobile && (
          <div className="kt-sub" style={{ fontSize: "0.875rem", color: "#666", marginTop: "4px" }}>
            <ArtistNames artists={item.track.artists} />
            {" · "}
            {formatReleaseDate(item.track)}
          </div>
        )}
      </TableCell>
      {!props.isMobile && (
        <TableCell>
          <ArtistNames artists={item.track.artists} />
        </TableCell>
      )}
      <TableCell>
        {keyInfo ? (
          <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
            {props.setOverride ? (
              <TrackEditor
                camelot={camelot}
                keyLabel={keyLabel}
                keyColor={keyColor}
                chords={props.chords}
                isAnchor={isAnchor}
                onToggleAnchor={() =>
                  props.onToggleAnchor && props.onToggleAnchor(item)
                }
                onSetKey={(c) =>
                  props.setOverride(item.track.id, { keyOverride: c })
                }
                onSetChords={(arr) =>
                  props.setOverride(item.track.id, { chordsOverride: arr })
                }
                hasKeyOverride={!!(props.override && props.override.keyOverride)}
                hasChordsOverride={
                  !!(props.override && props.override.chordsOverride)
                }
              />
            ) : (
              keyChip(keyLabel)
            )}
            {props.scStatus === "preview" && (
              <span
                title="Approximate — analyzed from a 30s SoundCloud preview"
                style={{ color: "#ff5500", fontWeight: 700 }}
              >
                ~
              </span>
            )}
            {props.chords && props.chords.length > 0 && (
              <Tooltip
                arrow
                enterTouchDelay={0}
                title={`Chords (est.): ${props.chords.join(" → ")}`}
              >
                <MusicNoteIcon
                  style={{ fontSize: 15, color: "#9aa0a6", cursor: "help" }}
                />
              </Tooltip>
            )}
          </span>
        ) : props.scStatus === "loading" ? (
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 5,
              color: "#888",
              fontSize: "0.8rem",
            }}
          >
            <CircularProgress size={12} style={{ color: "#ff5500" }} />
            analyzing…
          </span>
        ) : props.scStatus === "unavailable" ? (
          <span
            title="Only available on SoundCloud — no stream we can analyze"
            style={{
              backgroundColor: "rgba(0,0,0,0.08)",
              color: "#666",
              padding: "2px 8px",
              borderRadius: 10,
              fontSize: "0.72rem",
              fontWeight: 700,
              whiteSpace: "nowrap",
            }}
          >
            SC-only
          </span>
        ) : props.scStatus === "failed" ? (
          <span
            title="Couldn't analyze — use Retry"
            style={{
              backgroundColor: "#ff5500",
              color: "#fff",
              padding: "2px 8px",
              borderRadius: 10,
              fontSize: "0.72rem",
              fontWeight: 700,
              whiteSpace: "nowrap",
            }}
          >
            ⚠ Failed
          </span>
        ) : props.scStatus === "set" ? (
          <span
            title="Long DJ set — not analyzed"
            style={{
              backgroundColor: "#ff5500",
              color: "#fff",
              padding: "2px 8px",
              borderRadius: 10,
              fontSize: "0.72rem",
              fontWeight: 700,
            }}
          >
            Set
          </span>
        ) : (
          "N/A"
        )}
      </TableCell>
      {!props.isMobile && (
        <TableCell>
          {trackKey ? (trackKey.mode === 1 ? "Major" : "Minor") : "N/A"}
        </TableCell>
      )}
      <TableCell className="kt-bpm">
        {trackKey ? (
          isSoundcloud && props.onOverrideBpm && Number.isFinite(trackKey.bpm) ? (
            <BpmOverride
              bpm={trackKey.bpm}
              onSet={(v) => props.onOverrideBpm(item.track.id, v)}
            />
          ) : (
            Math.round(trackKey.bpm)
          )
        ) : (
          "N/A"
        )}
      </TableCell>
      {!props.isTablet && (
        <TableCell style={{ whiteSpace: "nowrap" }}>
          {formatReleaseDate(item.track)}
        </TableCell>
      )}
      {!props.isTablet && !props.hideEnergy && (
        <TableCell>
          {trackKey && trackKey.energy != null ? (
            <div
              title={`Energy ${Math.round(trackKey.energy * 100)}%`}
              style={{
                width: 46,
                height: 6,
                background: "rgba(128,128,128,0.2)",
                borderRadius: 3,
              }}
            >
              <div
                style={{
                  width: `${Math.round(trackKey.energy * 100)}%`,
                  height: 6,
                  borderRadius: 3,
                  background: `hsl(${(1 - trackKey.energy) * 200}, 75%, 48%)`,
                }}
              />
            </div>
          ) : (
            "—"
          )}
        </TableCell>
      )}
    </TableRow>
  );
};

// Memoized so rows skip re-rendering when Playlist re-renders without their
// props changing (e.g. when an unrelated app-level dialog opens).
export default React.memo(Row);
