import React from "react";

import { buildScFetch } from "../../utils/soundcloudCrates";
import { fetchAudioFeatures } from "../../utils/disco/discoData";
import { parseTracklist } from "../../utils/setsearch/parse";
import { makeSpotifySearch, makeSoundcloudSearch } from "../../utils/setsearch/match";
import { initialEntries, runImport } from "../../utils/setsearch/importer";
import { youtubeId } from "../../utils/setsearch/youtube";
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

  /** Create a set crate from pasted text and start matching. Resolves to its id. */
  const importSet = React.useCallback(
    async ({ title, link, text }) => {
      const uid = live.current.userId;
      const parsed = parseTracklist(text);
      const entries = initialEntries(parsed.entries);
      const videoId = youtubeId(link);
      const source = { kind: "paste", url: link ? String(link).trim() : null, videoId };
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

  const value = React.useMemo(
    () => ({ sets, loadError, load, ensureLoaded, running, runError, scConnected, importSet, resume, stop, rename, remove, loadData }),
    [sets, loadError, load, ensureLoaded, running, runError, scConnected, importSet, resume, stop, rename, remove, loadData]
  );
  return <SetSearchContext.Provider value={value}>{children}</SetSearchContext.Provider>;
}
