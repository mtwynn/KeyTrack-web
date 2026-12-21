// Set crates' Deck skin: the crate in a dark, compact DJ-software look, whatever
// the app theme. These colors style Set Search's own parts; styles/deck.scss
// (same palette) restyles the shared crate table.
import { makeAppTheme } from "../../theme";

export const DECK = {
  bg: "#121315",
  panel: "#17181b",
  line: "#2b2e33",
  ink: "#d7d9dc",
  muted: "#878d96",
  green: "#1ed760",
  greenInk: "#06210f",
  timeLine: "#2e5a3c",
  now: "#123a22",
  band: "#16171a",
  ok: "#22c55e",
  jump: "#f59e0b",
  note: "#f5b942",
  font: '"Helvetica Neue", Helvetica, Arial, sans-serif',
  mono: '"SF Mono", ui-monospace, Menlo, monospace',
};

// Dialogs a Deck crate opens are dark too, in the app's dark theme.
export const DECK_THEME = makeAppTheme("dark");

const SKIN_KEY = "keytrack_set_skin";

// The look set crates open in on this device: "studio" (the default) or "deck".
export function savedSkin() {
  try {
    return window.localStorage.getItem(SKIN_KEY) === "deck" ? "deck" : "studio";
  } catch (e) {
    return "studio";
  }
}

export function saveSkin(skin) {
  try {
    window.localStorage.setItem(SKIN_KEY, skin);
  } catch (e) {
    /* storage blocked: the look just isn't kept */
  }
}
