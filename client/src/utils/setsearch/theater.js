// Set Search theater: which moment of the tracklist a set's video is at, what
// comes next, and where the video was left on this device.

/**
 * The moment playing at `t` seconds: the one with the latest start at or before
 * it. -1 before the first moment, or when the tracklist has no times.
 */
export function momentAt(moments, t) {
  if (!moments || t == null || !Number.isFinite(t)) return -1;
  let best = -1;
  moments.forEach((m, i) => {
    if (m.t != null && m.t <= t && (best < 0 || m.t >= moments[best].t)) best = i;
  });
  return best;
}

// The `n` timed moments after moment `i` (from the top when nothing plays yet).
export function upNext(moments, i, n = 4) {
  const out = [];
  for (let j = Math.max(0, i + 1); j < (moments || []).length && out.length < n; j++) {
    if (moments[j].t != null) out.push(j);
  }
  return out;
}

const positionKey = (setId) => `keytrack_set_video:${setId}`;

// Where this set's video was left on this device, in seconds (0 if never).
export function savedPosition(setId) {
  try {
    const v = JSON.parse(window.localStorage.getItem(positionKey(setId)));
    return v && Number.isFinite(v.t) && v.t > 0 ? v.t : 0;
  } catch (e) {
    return 0;
  }
}

export function savePosition(setId, t) {
  try {
    if (Number.isFinite(t) && t > 0) window.localStorage.setItem(positionKey(setId), JSON.stringify({ t: Math.round(t) }));
    else window.localStorage.removeItem(positionKey(setId));
  } catch (e) {
    /* storage full or blocked: the position just isn't kept */
  }
}

export const watchUrl = (videoId, t) => `https://www.youtube.com/watch?v=${videoId}${t > 0 ? `&t=${Math.floor(t)}s` : ""}`;
