import React from "react";
import { Badge } from "@material-ui/core";
import { RecentActors } from "@material-ui/icons";

import { useDisco } from "./DiscoContext";

// The DiscoSearch nav icon, badged with new releases from your favorites.
export default function DiscoNavIcon() {
  const d = useDisco();
  const n = d ? d.radarNew.length : 0;
  return n ? (
    <Badge badgeContent={n} color="primary">
      <RecentActors />
    </Badge>
  ) : (
    <RecentActors />
  );
}
