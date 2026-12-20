// Access tokens for the Spotify Web Playback SDK, which asks for one when it
// connects and again when its token expires, and fails with "Authentication
// failed" if handed an expired one. KeyTrack's refresh timer can run late (the
// page just opened, the laptop slept), so the stored token is handed out only
// while it has time left; otherwise it's refreshed first.

/**
 * `read()` returns the stored `{ access_token, expires_at }`; `refresh()` gets a
 * new token and stores it. Concurrent refreshes share one request, since
 * Spotify may rotate the refresh token each time it's used.
 */
export function makeTokenSource({ read, refresh, marginMs = 60 * 1000, now = () => Date.now() }) {
  let inflight = null;
  const refreshOnce = () => {
    if (!inflight) {
      inflight = Promise.resolve()
        .then(refresh)
        .finally(() => {
          inflight = null;
        });
    }
    return inflight;
  };
  return {
    refresh: refreshOnce,
    // The stored token while it has more than `marginMs` left; otherwise, or
    // when forced, a refreshed one.
    async get(force = false) {
      const stored = read();
      if (!force && stored.access_token && stored.expires_at - now() > marginMs) return stored.access_token;
      await refreshOnce();
      return read().access_token || "";
    },
  };
}
