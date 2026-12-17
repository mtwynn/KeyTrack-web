import React from "react";
import { makeStyles } from "@material-ui/core";

import { useDiscoNav } from "./DiscoContext";

const useStyles = makeStyles({
  link: {
    font: "inherit",
    color: "inherit",
    background: "none",
    border: 0,
    padding: 0,
    margin: 0,
    cursor: "pointer",
    textAlign: "left",
    "&:hover": { textDecoration: "underline" },
    "&:focus-visible": { outline: "2px solid #1ED760", outlineOffset: 2, borderRadius: 2 },
  },
});

// A track's artist credits. Each name opens that artist's DiscoSearch crate.
export default function ArtistNames({ artists }) {
  const classes = useStyles();
  const nav = useDiscoNav();
  return (artists || []).map((a, i) => (
    <React.Fragment key={`${a && (a.id || a.name)}-${i}`}>
      {i > 0 ? ", " : ""}
      {nav && a && nav.canOpen(a) ? (
        <button
          type="button"
          className={classes.link}
          onClick={(e) => {
            e.stopPropagation();
            nav.open(a);
          }}
        >
          {a.name}
        </button>
      ) : (
        a && a.name
      )}
    </React.Fragment>
  ));
}
