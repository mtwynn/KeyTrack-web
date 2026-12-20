import { createMuiTheme } from "@material-ui/core/styles";

// Spotify green, used as the primary accent across both themes.
const GREEN = "#1ED760";
const GREEN_DARK = "#1DB954";
// The darker green KeyTrack uses for text on light paper (DiscoBits' greenInk):
// Spotify green is too light to read as text on white.
const GREEN_INK = "#0b7a37";

const fontFamily = [
  "-apple-system",
  "BlinkMacSystemFont",
  '"Segoe UI"',
  "Roboto",
  '"Helvetica Neue"',
  "Arial",
  "sans-serif",
].join(",");

// Build a Material-UI theme for the given mode ("light" | "dark"). The shell
// (hero, tiles, app bar, dialogs) reads from these palette values so flipping
// the toggle restyles the whole app.
export const makeAppTheme = (mode) =>
  createMuiTheme({
    palette: {
      type: mode,
      primary: { main: GREEN, dark: GREEN_DARK, contrastText: "#ffffff" },
      ...(mode === "dark"
        ? {
            background: { default: "#121212", paper: "#1c1c1c" },
            text: { primary: "#f5f5f5", secondary: "#a8a8a8" },
          }
        : {
            background: { default: "#fafafa", paper: "#ffffff" },
            text: { primary: "#191414", secondary: "#6b7280" },
          }),
    },
    typography: { fontFamily },
    shape: { borderRadius: 12 },
    overrides: {
      // A focused field's label, e.g. "Title" while typing a set's name.
      MuiFormLabel: {
        root: { "&$focused": { color: mode === "dark" ? GREEN : GREEN_INK } },
      },
    },
  });

export const THEME_STORAGE_KEY = "keytrack_theme";
