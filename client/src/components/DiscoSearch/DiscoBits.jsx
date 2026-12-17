// Small shared pieces for DiscoSearch: color tokens, avatars, chips and the
// Spotify / SoundCloud link glyphs. Mirrors the signed-off design.

import React from "react";
import { Avatar } from "@material-ui/core";

import KeyMap from "../../utils/KeyMap";
import { camelotColor } from "../../utils/harmonic";
import { genreHue } from "../../utils/disco/genres";
import { SpotifyIcon, SoundcloudIcon } from "../BrandIcons";

export const SC_ORANGE = "#ff5500";
export const HERO_BLACK = "#191414";

// Design tokens resolved against the MUI theme (light / dark).
export const tokens = (theme) => {
  const dark = theme.palette.type === "dark";
  return {
    dark,
    green: theme.palette.primary.main,
    greenD: theme.palette.primary.dark,
    greenInk: dark ? "#3be07a" : "#0b7a37",
    onGreen: "#08210f",
    sc: SC_ORANGE,
    scInk: dark ? "#ff7a33" : "#c2410c",
    bg: theme.palette.background.default,
    paper: theme.palette.background.paper,
    paper2: dark ? "#232323" : "#f4f5f4",
    ink: theme.palette.text.primary,
    muted: theme.palette.text.secondary,
    line: dark ? "rgba(255,255,255,0.14)" : "rgba(110,110,120,0.24)",
    line2: dark ? "rgba(255,255,255,0.07)" : "rgba(110,110,120,0.12)",
    tint: dark ? "#16261b" : "#edf7ef",
    hover: dark ? "rgba(255,255,255,0.05)" : "rgba(25,20,20,0.045)",
    sh1: "0 1px 2px rgba(0,0,0,0.08), 0 1px 3px rgba(0,0,0,0.06)",
    sh6: "0 8px 18px rgba(0,0,0,0.14), 0 2px 6px rgba(0,0,0,0.08)",
  };
};

export const genreColor = (g) => `hsl(${genreHue(g)}, 60%, 50%)`;

const hashHue = (s) => {
  let h = 0;
  for (let i = 0; i < (s || "").length; i++) h = (h * 31 + s.charCodeAt(i)) % 360;
  return h;
};

const initials = (name) =>
  String(name || "?")
    .replace(/[^\p{L}\p{N} ]/gu, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("") || "?";

export function ArtistAvatar({ name, image, size = 44, style, square }) {
  return (
    <Avatar
      src={image || undefined}
      alt={name || ""}
      variant={square ? "rounded" : "circle"}
      style={{
        width: size,
        height: size,
        fontSize: Math.round(size * 0.38),
        fontWeight: 700,
        backgroundColor: `hsl(${hashHue(name)}, 42%, 28%)`,
        color: `hsl(${(hashHue(name) + 38) % 360}, 82%, 72%)`,
        ...style,
      }}
    >
      {initials(name)}
    </Avatar>
  );
}

// Cover art with a neutral fallback when a release has none.
export function Cover({ src, size, radius = 6, style, eager }) {
  return (
    <span
      style={{
        display: "block",
        width: size,
        height: size,
        borderRadius: radius,
        overflow: "hidden",
        flex: "none",
        background: src ? undefined : "linear-gradient(135deg, #2a2a2a, #3d3d3d)",
        ...style,
      }}
    >
      {src && (
        <img
          src={src}
          alt=""
          loading={eager ? "eager" : "lazy"}
          style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
        />
      )}
    </span>
  );
}

const VERSION_COLORS = {
  Remix: ["#2563eb", "#7aa7ff"],
  VIP: ["#b42390", "#f07fd3"],
  Flip: ["#0e7d73", "#4fd1c5"],
  Bootleg: ["#b45309", "#f6ad55"],
  Edit: ["#6d28d9", "#b794f4"],
  Extended: ["#4b5563", "#cbd5e0"],
  Mashup: ["#be123c", "#fb7185"],
};

export function VersionChip({ type, onDark, style }) {
  if (!type || type === "Original") return null;
  const color = (VERSION_COLORS[type] || VERSION_COLORS.Extended)[onDark ? 1 : 0];
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        height: 18,
        padding: "0 6px",
        borderRadius: 5,
        fontSize: 10.5,
        fontWeight: 700,
        letterSpacing: "0.02em",
        verticalAlign: "middle",
        whiteSpace: "nowrap",
        border: "1px solid currentColor",
        color,
        ...style,
      }}
    >
      {type}
    </span>
  );
}

export function NewBadge({ children = "NEW", style }) {
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        height: 18,
        padding: "0 6px",
        borderRadius: 9,
        background: "#1ed760",
        color: "#08210f",
        fontSize: 10.5,
        fontWeight: 800,
        letterSpacing: "0.02em",
        whiteSpace: "nowrap",
        verticalAlign: "middle",
        ...style,
      }}
    >
      {children}
    </span>
  );
}

export const camelotOf = (key, mode) =>
  key != null && KeyMap[key] && (mode === 0 || mode === 1) ? KeyMap[key].camelot[mode] : null;

export function KeyChip({ code, style }) {
  const c = camelotColor(code);
  if (!c) return null;
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        minWidth: 34,
        height: 24,
        padding: "0 7px",
        borderRadius: 12,
        fontWeight: 700,
        fontSize: 12,
        fontVariantNumeric: "tabular-nums",
        background: c.bg,
        color: c.text,
        ...style,
      }}
    >
      {code}
    </span>
  );
}

export const BrandMark = ({ src, size = 16, color }) =>
  src === "sc" ? (
    <SoundcloudIcon size={size} color={color || SC_ORANGE} />
  ) : (
    <SpotifyIcon size={size} color={color || "#1ED760"} />
  );

// Spotify presence + SoundCloud link state for an artist card.
export function LinkGlyphs({ view, muted }) {
  const sc = view.link;
  const scTitle =
    sc === "linked" || sc === "sconly"
      ? "SoundCloud linked"
      : sc === "review"
      ? "SoundCloud match to review"
      : sc === "not"
      ? "Not on SoundCloud"
      : "No SoundCloud link";
  const faded = sc === "none" || sc === "not";
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
      {view.spotifyId && (
        <span title="On Spotify" style={{ display: "inline-flex" }}>
          <SpotifyIcon size={18} color="#1ED760" />
        </span>
      )}
      <span title={scTitle} style={{ position: "relative", display: "inline-flex", width: 18, height: 18 }}>
        <SoundcloudIcon
          size={18}
          color={faded ? muted : SC_ORANGE}
          style={{ opacity: faded ? 0.4 : sc === "review" ? 0.55 : 1 }}
        />
        {sc === "not" && (
          <span
            style={{
              position: "absolute",
              left: -1,
              right: -1,
              top: 8,
              height: 2,
              background: muted,
              transform: "rotate(-35deg)",
            }}
          />
        )}
        {sc === "review" && (
          <b
            style={{
              position: "absolute",
              right: -7,
              top: -6,
              minWidth: 13,
              height: 13,
              borderRadius: 7,
              background: SC_ORANGE,
              color: "#fff",
              fontSize: 9.5,
              lineHeight: "13px",
              textAlign: "center",
              fontWeight: 800,
            }}
          >
            ?
          </b>
        )}
        {sc === "linked" && view.scAccounts.length > 1 && (
          <i
            style={{
              position: "absolute",
              right: -7,
              bottom: -5,
              fontStyle: "normal",
              fontSize: 9.5,
              fontWeight: 800,
              color: SC_ORANGE,
            }}
          >
            {view.scAccounts.length}
          </i>
        )}
      </span>
    </span>
  );
}
