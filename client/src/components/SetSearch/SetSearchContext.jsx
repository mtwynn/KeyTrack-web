import React from "react";

import { buildScFetch } from "../../utils/soundcloudCrates";
import { fetchAudioFeatures, scPaced } from "../../utils/disco/discoData";
import { parseTracklist } from "../../utils/setsearch/parse";
import { makeSpotifySearch, makeSoundcloudSearch } from "../../utils/setsearch/match";
import { initialEntries, runImport, countsOf, slimFeatures } from "../../utils/setsearch/importer";
import { resolveTrackLink, applyFix, fixedMatch, removedMatch } from "../../utils/setsearch/fix";
import { youtubeId, lookupYoutube } from "../../utils/setsearch/youtube";
import { watchUrl } from "../../utils/setsearch/theater";
import { listSetCrates, createSetCrate, saveSetProgress, loadSetData, renameSetCrate, deleteSetCrate } from "../../utils/setsearch/store";

// Set Search state that outlives the tab: the list of set crates and the one
// import that may be running, so leaving the tab doesn't stop it.
const SetSearchContext = React.createContext(null);
export const useSetSearch = () => React.useContext(SetSearchContext);

export function SetSearchProvider({ spotifyWebApi, spotifyRetry, userId, soundcloud, discoApi, onRefreshSoundcloud, children }) {
  const scConnected = !!(soundcloud && soundcloud.connected && soundcloud.access_token);
  const scToken = soundcloud ? soundcloud.access_token : null;
  // Same fetcher DiscoSearch builds; App's token refresh is single-flight, so
  // two fetchers can't refresh twice.
  const scFetch = React.useMemo(
    () => (scConnected ? buildScFetch({ token: scToken, backend: discoApi, onRefreshToken: onRefreshSoundcloud }) : null),
    [scConnected, scToken, discoApi, onRefreshSoundcloud]
  );

  const [sets, setSets] = React.useState(null);
  const [loadError, setLoadError] = React.useState(false);
  const [running, setRunning] = React.useState(null);
  const [runError, setRunError] = React.useState(null);
  const stopRef = React.useRef(false);
  const runningRef = React.useRef(null);
  const live = React.useRef({});
  live.current = { spotifyWebApi, spotifyRetry, scFetch, userId };

  const load = React.useCallback(async () => {
    if (!userId) return;
    setLoadError(false);
    try {
      setSets(await listSetCrates(userId));
    } catch (e) {
      console.error("Set Search: couldn't load set crates", e);
      setLoadError(true);
    }
  }, [userId]);

  const ensureLoaded = React.useCallback(() => {
    if (sets === null && !loadError) load();
  }, [sets, loadError, load]);

  const patchSet = (id, patch) => setSets((list) => list && list.map((s) => (s.id === id ? { ...s, ...patch } : s)));

  const run = React.useCallback(async (id, moments, entries) => {
    if (runningRef.current) return null;
    const { spotifyWebApi: api, spotifyRetry: retry, scFetch: sc, userId: uid } = live.current;
    runningRef.current = id;
    stopRef.current = false;
    setRunError(null);
    setRunning({ id, done: 0, total: null, moments, entries });
    patchSet(id, { status: "matching" });
    try {
      const res = await runImport({
        entries,
        searchSpotify: makeSpotifySearch(api, retry),
        searchSoundcloud: sc ? makeSoundcloudSearch(sc) : null,
        fetchFeatures: (ids) => fetchAudioFeatures(api, retry, ids),
        save: ({ entries: es, status }) => saveSetProgress(uid, id, { moments, entries: es, status }),
        shouldStop: () => stopRef.current,
        onProgress: ({ done, total, entries: es }) => setRunning((r) => (r && r.id === id ? { ...r, done, total, entries: es } : r)),
      });
      patchSet(id, { status: res.status, quota: res.quota, counts: { ...res.counts, moments: moments.length } });
      return res;
    } catch (e) {
      console.error("Set Search: import failed", e);
      setRunError({ id });
      patchSet(id, { status: "paused" });
      return null;
    } finally {
      runningRef.current = null;
      setRunning(null);
    }
  }, []);

  const findTracklist = React.useCallback((videoId, signal) => lookupYoutube(discoApi, videoId, signal), [discoApi]);

  /** Create a set crate from the reviewed tracklist and start matching. Resolves to its id. */
  const importSet = React.useCallback(
    async ({ title, link, text, kind = "paste" }) => {
      const uid = live.current.userId;
      const parsed = parseTracklist(text);
      const entries = initialEntries(parsed.entries);
      const videoId = youtubeId(link);
      const source = { kind, url: videoId ? watchUrl(videoId) : null, videoId };
      const { id, summary } = await createSetCrate(uid, { title: title.trim(), source, raw: text, moments: parsed.moments, entries });
      setSets((list) => [{ id, ...summary }, ...(list || [])]);
      run(id, parsed.moments, entries);
      return id;
    },
    [run]
  );

  const resume = React.useCallback(
    async (id) => {
      const data = await loadSetData(live.current.userId, id);
      if (data) run(id, data.moments, data.entries);
    },
    [run]
  );

  const stop = React.useCallback(() => {
    stopRef.current = true;
  }, []);

  const rename = React.useCallback(async (id, title) => {
    await renameSetCrate(live.current.userId, id, title);
    patchSet(id, { title });
  }, []);

  const remove = React.useCallback(async (id) => {
    if (runningRef.current === id) stopRef.current = true;
    await deleteSetCrate(live.current.userId, id);
    setSets((list) => list && list.filter((s) => s.id !== id));
  }, []);

  // The crate shows live entries while its import runs.
  const loadData = React.useCallback(async (id) => loadSetData(live.current.userId, id), []);

  /** The track a pasted link (from trackLink) points at: { source, track } or null. */
  const resolveLink = React.useCallback(async (link) => {
    const { spotifyWebApi: api, spotifyRetry: retry, scFetch: sc } = live.current;
    return resolveTrackLink(link, {
      getSpotifyTrack: (tid) => retry(() => api.getTrack(tid)),
      resolveSoundcloud: (url) => {
        if (!sc) throw new Error("SoundCloud isn't connected");
        return scPaced(() => sc(`/soundcloud/resolve?url=${encodeURIComponent(url)}`));
      },
    });
  }, []);

  /**
   * Fix a match by hand, on that entry and every other play of its track.
   * `choice` is { source, track, score } to confirm, or null to remove the
   * match. Saves, then resolves to the set's new entries.
   */
  const fixMatch = React.useCallback(async (id, { moments, entries }, order, choice) => {
    if (runningRef.current === id) throw new Error("This set is still matching");
    const { spotifyWebApi: api, spotifyRetry: retry, userId: uid } = live.current;
    let match = removedMatch();
    if (choice) {
      let { track } = choice;
      // Key and tempo for a Spotify track, as an import attaches them.
      if (choice.source === "spotify" && !track.features) {
        const [f] = await fetchAudioFeatures(api, retry, [track.id]);
        if (f) track = { ...track, features: slimFeatures(f) };
      }
      match = fixedMatch({ ...choice, track });
    }
    const next = applyFix(entries, order, match);
    await saveSetProgress(uid, id, { moments, entries: next });
    patchSet(id, { counts: { ...countsOf(next), moments: moments.length } });
    return next;
  }, []);

  const value = React.useMemo(
    () => ({ sets, loadError, load, ensureLoaded, running, runError, scConnected, findTracklist, importSet, resume, stop, rename, remove, loadData, resolveLink, fixMatch }),
    [sets, loadError, load, ensureLoaded, running, runError, scConnected, findTracklist, importSet, resume, stop, rename, remove, loadData, resolveLink, fixMatch]
  );
  return <SetSearchContext.Provider value={value}>{children}</SetSearchContext.Provider>;
}
