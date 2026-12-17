// DiscoSearch state for the whole app: the artist index, your saved artist
// records, Spotify profiles, the link review queue, the new-release radar and
// which crate is open. Lives at App level so artist names in any crate can
// open a discography, and the radar badge shows without visiting the page.

import React from "react";

import { buildArtistIndex } from "../../utils/disco/artistIndex";
import { buildArtistViews, newReleases } from "../../utils/disco/artistModel";
import { readRecord, writeRecord } from "../../utils/disco/discoCache";
import {
  loadLibrarySources,
  loadProfiles,
  loadRadar,
  scPaced,
  searchArtistsElsewhere,
} from "../../utils/disco/discoData";
import { syncDiscoArtists, saveDiscoArtist, saveDiscoArtists } from "../../utils/disco/discoStore";
import { cachedMbGenres, markChecked, runLinkPipeline } from "../../utils/disco/linkPipeline";
import { parseSoundcloudSlug } from "../../utils/disco/names";
import { scUserRef } from "../../utils/disco/artistIndex";
import { fetchCrateMeta } from "../../utils/crateMeta";
import { buildScFetch } from "../../utils/soundcloudCrates";

const DiscoDataContext = React.createContext(null);
const DiscoNavContext = React.createContext(null);

export const useDisco = () => React.useContext(DiscoDataContext);
export const useDiscoNav = () => React.useContext(DiscoNavContext);

const LINK_LIMIT = parseInt(process.env.REACT_APP_DISCO_LINK_LIMIT || "", 10) || 0;
// Dev option: everything runs, but nothing is saved to your KeyTrack data.
const DRY_RUN = process.env.REACT_APP_DISCO_DRY_RUN === "1";

const storedLink = (user, via) => ({
  id: String(user.id),
  urn: user.urn || `soundcloud:users:${user.id}`,
  permalink: user.permalink || "",
  permalinkUrl: user.permalinkUrl || user.permalink_url || "",
  username: user.username || "",
  avatar: user.avatar || null,
  via,
  at: Date.now(),
});

// Serializable review queue: { [artistKey]: [{ user, evidence, score }] }.
const toReviewMap = (obj) => new Map(Object.entries(obj || {}));

export function DiscoProvider({
  spotifyWebApi,
  spotifyRetry,
  playlists,
  userId,
  soundcloud,
  discoApi,
  onRefreshSoundcloud,
  hideSets,
  children,
}) {
  const scConnected = !!(soundcloud && soundcloud.connected && soundcloud.access_token);
  const scToken = soundcloud ? soundcloud.access_token : null;
  const scFetch = React.useMemo(
    () =>
      scConnected
        ? buildScFetch({ token: scToken, backend: discoApi, onRefreshToken: onRefreshSoundcloud })
        : null,
    [scConnected, scToken, discoApi, onRefreshSoundcloud]
  );

  const [phase, setPhase] = React.useState("idle");
  const [progress, setProgress] = React.useState(null);
  const [stored, setStored] = React.useState(() => new Map());
  const [storedReady, setStoredReady] = React.useState(false);
  const [index, setIndex] = React.useState(null);
  const [profiles, setProfiles] = React.useState({});
  const [mbGenres, setMbGenres] = React.useState(() => new Map());
  const [review, setReview] = React.useState(() => new Map());
  const [radar, setRadar] = React.useState([]);
  const [linking, setLinking] = React.useState(null);
  const [linkStats, setLinkStats] = React.useState(null);
  const [crate, setCrate] = React.useState(null);
  const [reviewOpen, setReviewOpen] = React.useState(null);

  const live = React.useRef({});
  live.current = { spotifyWebApi, spotifyRetry, playlists, userId, scFetch, discoApi, stored };
  const sourcesRef = React.useRef(null);
  const loadingRef = React.useRef(null);
  const linkRunRef = React.useRef(false);
  const cancelRef = React.useRef({ current: false });

  // --- saved records ---------------------------------------------------------
  React.useEffect(() => {
    if (!userId) return undefined;
    let alive = true;
    Promise.all([syncDiscoArtists(userId), readRecord("review", {})])
      .then(([docs, rv]) => {
        if (!alive) return;
        setStored(docs);
        setReview(toReviewMap(rv));
        setStoredReady(true);
      })
      .catch((e) => {
        console.warn("DiscoSearch: couldn't load saved artists", e && e.message);
        if (alive) setStoredReady(true);
      });
    return () => {
      alive = false;
    };
  }, [userId]);

  const patchStored = React.useCallback(
    (key, partial) => {
      setStored((prev) => {
        const next = new Map(prev);
        next.set(key, { ...(prev.get(key) || {}), ...partial });
        return next;
      });
      if (userId && !DRY_RUN) {
        saveDiscoArtist(userId, key, partial).catch((e) =>
          console.warn("DiscoSearch: couldn't save artist", key, e && e.message)
        );
      }
    },
    [userId]
  );

  const persistReview = (map) =>
    writeRecord("review", Object.fromEntries(Array.from(map.entries())));

  const updateReview = React.useCallback((fn) => {
    setReview((prev) => {
      const next = fn(new Map(prev));
      persistReview(next);
      return next;
    });
  }, []);

  // --- index -----------------------------------------------------------------
  const rebuildIndex = React.useCallback((docs) => {
    const src = sourcesRef.current;
    if (!src) return;
    const scLinks = new Map();
    const names = new Map();
    docs.forEach((d, key) => {
      if (d.name) names.set(key, d.name);
      (d.sc || []).forEach((s) => scLinks.set(String(s.id), key));
    });
    setIndex(buildArtistIndex({ ...src, scLinks, names }));
  }, []);

  React.useEffect(() => {
    if (storedReady && sourcesRef.current) rebuildIndex(stored);
  }, [stored, storedReady, rebuildIndex]);

  const ensureLoaded = React.useCallback(() => {
    if (loadingRef.current) return loadingRef.current;
    if (!live.current.userId || !live.current.playlists) return Promise.resolve();
    const run = (async () => {
      const { spotifyWebApi: api, spotifyRetry: retry, playlists: pls, userId: uid, scFetch: sc } = live.current;
      setPhase("loading");
      try {
        const crateMeta = await fetchCrateMeta(uid).catch(() => ({}));
        const sources = await loadLibrarySources({
          spotifyWebApi: api,
          spotifyRetry: retry,
          playlists: pls,
          userId: uid,
          scFetch: sc,
          crateMeta,
          onProgress: setProgress,
          cancelRef: cancelRef.current,
        });
        sourcesRef.current = sources;
        rebuildIndex(live.current.stored);
        setPhase("profiles");
        const ids = new Set();
        sources.spotifyCrates.forEach((c) =>
          (c.items || []).forEach((it) =>
            ((it && it.track && it.track.artists) || []).forEach((a) => a && a.id && ids.add(a.id))
          )
        );
        live.current.stored.forEach((d, key) => key.startsWith("sp:") && ids.add(key.slice(3)));
        const profs = await loadProfiles({
          spotifyIds: Array.from(ids),
          spotifyWebApi: api,
          spotifyRetry: retry,
          onProgress: setProgress,
          cancelRef: cancelRef.current,
        });
        setProfiles({ ...profs });
        setProgress(null);
        setPhase("ready");
      } catch (e) {
        console.error("DiscoSearch: load failed", e);
        setProgress(null);
        setPhase("error");
        loadingRef.current = null;
      }
    })();
    loadingRef.current = run;
    return run;
  }, [rebuildIndex]);

  // MusicBrainz genres come from the link lookups' cache.
  React.useEffect(() => {
    if (!index) return;
    let alive = true;
    cachedMbGenres(index.artists).then((m) => alive && setMbGenres(m));
    return () => {
      alive = false;
    };
  }, [index, linkStats]);

  // --- linking -----------------------------------------------------------------
  const runLinking = React.useCallback(
    async ({ force = false } = {}) => {
      const { scFetch: sc, discoApi: api, spotifyWebApi: spApi, spotifyRetry: retry, userId: uid } = live.current;
      if (!sc || !index || linkRunRef.current || !uid) return;
      linkRunRef.current = true;
      setLinking({ step: "Starting", done: 0, total: 0 });
      try {
        const res = await runLinkPipeline({
          artists: index.artists,
          isrcPairs: index.isrcPairs,
          stored: live.current.stored,
          scFetch: sc,
          discoApi: api,
          spotifyWebApi: spApi,
          spotifyRetry: retry,
          limit: LINK_LIMIT,
          force,
          onProgress: (p) => setLinking(p),
          cancelRef: cancelRef.current,
        });
        const writes = [];
        const docs = new Map(live.current.stored);
        res.autoLinks.forEach((links, key) => {
          const cur = docs.get(key) || {};
          const have = new Set((cur.sc || []).map((s) => String(s.id)));
          const add = links.filter((l) => !have.has(String(l.user.id))).map((l) => storedLink(l.user, l.via));
          if (!add.length) return;
          const name = cur.name || (index.artists.get(key) || {}).name || res.names.get(key) || "";
          const partial = { name, sc: [...(cur.sc || []), ...add], notOnSc: false };
          docs.set(key, { ...cur, ...partial });
          writes.push([key, partial]);
        });
        // Show the links even if saving fails. Their artists stay due for a
        // re-check, so the next run derives them again from cached evidence and
        // retries the save. A dry run leaves no marks, so the real run checks all.
        let saved = !DRY_RUN;
        if (writes.length) {
          setStored(docs);
          if (saved) {
            saved = await saveDiscoArtists(uid, writes).then(
              () => true,
              (e) => {
                console.warn("DiscoSearch: couldn't save links", e && e.message);
                return false;
              }
            );
          }
        }
        if (saved) await markChecked(res.checked).catch(() => {});
        updateReview((prev) => {
          res.checked.forEach((key) => prev.delete(key));
          res.autoLinks.forEach((_, key) => prev.delete(key));
          res.review.forEach((list, key) => {
            if (docs.get(key) && ((docs.get(key).sc || []).length || docs.get(key).notOnSc)) return;
            const artist = (index.artists.get(key) || {}).name || res.names.get(key) || "";
            prev.set(
              key,
              list.map((c) => ({ user: c.user, evidence: c.evidence, score: Math.round(c.score), artist }))
            );
          });
          return prev;
        });
        setLinkStats(res.stats);
        if (process.env.NODE_ENV !== "production") {
          window.__disco = { ...(window.__disco || {}), stats: res.stats, autoLinks: res.autoLinks, review: res.review };
          console.info("DiscoSearch link run", res.stats);
        }
      } catch (e) {
        console.error("DiscoSearch: linking failed", e);
      } finally {
        linkRunRef.current = false;
        setLinking(null);
      }
    },
    [index, updateReview]
  );

  const autoLinkedOnce = React.useRef(false);
  React.useEffect(() => {
    if (phase !== "ready" || !index || !scFetch || autoLinkedOnce.current) return;
    autoLinkedOnce.current = true;
    runLinking();
  }, [phase, index, scFetch, runLinking]);

  // --- radar -------------------------------------------------------------------
  const favoritesForRadar = React.useMemo(() => {
    const out = [];
    stored.forEach((d, key) => {
      if (!d.favorite || d.hidden) return;
      const scUrns = key.startsWith("sc:")
        ? [`soundcloud:users:${key.slice(3)}`]
        : (d.sc || []).map((s) => s.urn || `soundcloud:users:${s.id}`);
      out.push({ key, name: d.name || "", spotifyId: key.startsWith("sp:") ? key.slice(3) : null, scUrns });
    });
    return out;
  }, [stored]);
  const radarSig = favoritesForRadar.map((f) => `${f.key}:${f.scUrns.join("+")}`).sort().join(",");

  React.useEffect(() => {
    if (!storedReady || !spotifyWebApi) return undefined;
    if (!favoritesForRadar.length) {
      setRadar([]);
      return undefined;
    }
    // Starring several artists in a row settles into one fetch, and a newer
    // fetch stops the one before it. Away from DiscoSearch it waits a few
    // seconds so the Library's own loading gets Spotify first.
    const cancel = { current: false };
    const timer = setTimeout(() => {
      loadRadar({ favorites: favoritesForRadar, spotifyWebApi, spotifyRetry, scFetch, cancelRef: cancel })
        .then((r) => !cancel.current && setRadar(r))
        .catch((e) => console.warn("DiscoSearch: radar failed", e && e.message));
    }, phase === "idle" ? 8000 : 800);
    return () => {
      cancel.current = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storedReady, radarSig, scFetch, phase === "idle"]);

  // --- views -------------------------------------------------------------------
  const views = React.useMemo(
    () => (index ? buildArtistViews({ artists: index.artists, stored, profiles, mbGenres, review }) : []),
    [index, stored, profiles, mbGenres, review]
  );
  const viewsByKey = React.useMemo(() => new Map(views.map((v) => [v.key, v])), [views]);
  React.useEffect(() => {
    if (process.env.NODE_ENV !== "production") {
      window.__disco = { ...(window.__disco || {}), views, index, patch: patchStored };
    }
  }, [views, index, patchStored]);
  const radarNew = React.useMemo(() => {
    const vk = new Map();
    stored.forEach((d, key) => vk.set(key, { favorite: !!d.favorite, hidden: !!d.hidden, lastOpenedAt: d.lastOpenedAt || 0 }));
    // A release by several favorites is new if it's new for any of them.
    const perArtist = [];
    radar.forEach((r) => {
      if (hideSets && r.isSet) return;
      (r.artistKeys || [r.artistKey]).forEach((k) => perArtist.push({ ...r, artistKey: k }));
    });
    const fresh = newReleases(perArtist, vk);
    const byId = new Map();
    fresh.forEach((r) => {
      const cur = byId.get(r.id);
      if (cur) cur.newFor.push(r.artistKey);
      else byId.set(r.id, { ...r, newFor: [r.artistKey] });
    });
    return Array.from(byId.values());
  }, [radar, stored, hideSets]);

  // --- actions -----------------------------------------------------------------
  const nameFor = (key) => {
    const v = viewsByKey.get(key);
    return (v && v.name) || (stored.get(key) || {}).name || ((review.get(key) || [])[0] || {}).artist || "";
  };

  const toggleFavorite = (key, name) => {
    const cur = stored.get(key) || {};
    const favorite = !cur.favorite;
    patchStored(key, { favorite, favoritedAt: favorite ? Date.now() : null, name: name || nameFor(key) });
  };

  const setHidden = (key, hidden, name) => patchStored(key, { hidden, name: name || nameFor(key) });

  const linkAccount = (key, user, via = "You") => {
    const cur = stored.get(key) || {};
    const have = (cur.sc || []).filter((s) => String(s.id) !== String(user.id));
    patchStored(key, {
      name: cur.name || nameFor(key),
      sc: [...have, storedLink(user, via)],
      notOnSc: false,
      dismissed: (cur.dismissed || []).filter((id) => id !== String(user.id)),
    });
    updateReview((prev) => {
      prev.delete(key);
      prev.forEach((list, k) => {
        const rest = list.filter((c) => String(c.user.id) !== String(user.id));
        if (rest.length) prev.set(k, rest);
        else prev.delete(k);
      });
      return prev;
    });
  };

  const unlinkAccount = (key, userIdToDrop) => {
    const cur = stored.get(key) || {};
    patchStored(key, {
      sc: (cur.sc || []).filter((s) => String(s.id) !== String(userIdToDrop)),
      dismissed: Array.from(new Set([...(cur.dismissed || []), String(userIdToDrop)])),
    });
  };

  const dismissCandidates = (key, ids) => {
    const cur = stored.get(key) || {};
    patchStored(key, {
      name: cur.name || nameFor(key),
      dismissed: Array.from(new Set([...(cur.dismissed || []), ...ids.map(String)])),
    });
    updateReview((prev) => {
      const rest = (prev.get(key) || []).filter((c) => !ids.map(String).includes(String(c.user.id)));
      if (rest.length) prev.set(key, rest);
      else prev.delete(key);
      return prev;
    });
  };

  const markNotOnSc = (key) => {
    patchStored(key, { name: nameFor(key), notOnSc: true, sc: [] });
    updateReview((prev) => {
      prev.delete(key);
      return prev;
    });
  };

  const setTags = (key, tags) => patchStored(key, { tags, name: nameFor(key) });
  const setGenre = (key, genre) => patchStored(key, { genre: genre || null, name: nameFor(key) });
  const markOpened = (keys, names = {}) =>
    keys.forEach((key) => {
      const name = names[key] || nameFor(key);
      patchStored(key, { lastOpenedAt: Date.now(), ...(name ? { name } : {}) });
    });

  // SoundCloud account lookups for the review queue and the crate header.
  const searchScUsers = async (q) => {
    const sc = live.current.scFetch;
    if (!sc || !q.trim()) return [];
    const res = await scPaced(() => sc(`/soundcloud/search/users?q=${encodeURIComponent(q.trim())}&limit=10`));
    const list = res && res.collection ? res.collection : Array.isArray(res) ? res : [];
    return list.filter((u) => u && u.id != null).map(scUserRef);
  };
  const resolveScProfile = async (url) => {
    const sc = live.current.scFetch;
    const slug = parseSoundcloudSlug(String(url || "").trim().replace(/^(?!https?:\/\/)/, "https://"));
    if (!sc || !slug) return null;
    const res = await scPaced(() => sc(`/soundcloud/resolve?url=${encodeURIComponent(`https://soundcloud.com/${slug}`)}`));
    return res && res.kind === "user" ? scUserRef(res) : null;
  };

  const linkedTo = React.useMemo(() => {
    const m = new Map();
    stored.forEach((d, key) => (d.sc || []).forEach((s) => m.set(String(s.id), key)));
    return m;
  }, [stored]);

  const isKnown = ({ spotifyId, scUserId }) => {
    if (spotifyId) return viewsByKey.has(`sp:${spotifyId}`);
    if (scUserId) return linkedTo.has(scUserId) || viewsByKey.has(`sc:${scUserId}`);
    return false;
  };
  const searchElsewhere = (q) =>
    searchArtistsElsewhere({
      q,
      spotifyWebApi,
      spotifyRetry,
      scFetch,
      isKnown,
    });

  // --- crates ------------------------------------------------------------------
  // refs: what we know about an artist that may not be in your library yet.
  const openCrate = React.useCallback((keys, refs, { push = false } = {}) => {
    const list = Array.from(new Set(keys)).filter(Boolean);
    if (!list.length) return;
    setCrate((prev) => ({
      id: `${list.join("|")}#${Date.now()}`,
      keys: list,
      refs: new Map(Object.entries(refs || {})),
      back: push && prev ? prev : null,
    }));
  }, []);
  const closeCrate = React.useCallback(() => setCrate(null), []);
  const backCrate = React.useCallback(() => setCrate((prev) => (prev && prev.back) || null), []);

  // Stable navigation for table rows: an artist credit opens their crate.
  const navState = React.useRef({});
  navState.current = { linkedTo, crate, openCrate };
  const nav = React.useMemo(() => {
    const keyOf = (artist) => {
      if (!artist) return null;
      if (artist.id) return `sp:${artist.id}`;
      if (artist.scUser && artist.scUser.id != null) {
        const uid = String(artist.scUser.id);
        return navState.current.linkedTo.get(uid) || `sc:${uid}`;
      }
      return null;
    };
    return {
      canOpen: (artist) => {
        const key = keyOf(artist);
        const c = navState.current.crate;
        return !!key && !(c && c.keys.length === 1 && c.keys[0] === key);
      },
      open: (artist) => {
        const key = keyOf(artist);
        if (!key) return;
        const ref = artist.scUser
          ? { name: artist.name, scUser: artist.scUser }
          : { name: artist.name, spotifyId: artist.id };
        navState.current.openCrate([key], { [key]: ref }, { push: !!navState.current.crate });
      },
    };
  }, []);

  const value = {
    phase,
    canLoad: !!(userId && playlists),
    progress,
    storedReady,
    stored,
    index,
    views,
    viewsByKey,
    profiles,
    review,
    radar,
    radarNew,
    linking,
    linkStats,
    crate,
    reviewOpen,
    scConnected,
    scFetch,
    spotifyWebApi,
    spotifyRetry,
    ensureLoaded,
    runLinking,
    toggleFavorite,
    setHidden,
    linkAccount,
    unlinkAccount,
    dismissCandidates,
    markNotOnSc,
    setTags,
    setGenre,
    markOpened,
    searchScUsers,
    resolveScProfile,
    searchElsewhere,
    openCrate,
    closeCrate,
    backCrate,
    openReview: (only, opts) => setReviewOpen({ only: only || null, ...(opts || {}) }),
    closeReview: () => setReviewOpen(null),
  };

  return (
    <DiscoNavContext.Provider value={nav}>
      <DiscoDataContext.Provider value={value}>{children}</DiscoDataContext.Provider>
    </DiscoNavContext.Provider>
  );
}
