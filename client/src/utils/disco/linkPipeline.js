// The Spotify <-> SoundCloud linking pipeline. Each pass gathers evidence;
// linking.js scores it and decides what links on its own and what goes to
// review. Lookups are cached on the device and saved as the run goes, so an
// interrupted run picks up where it stopped. When each artist was last checked
// and searched lives on its saved record, so a run on one device spares the rest.

import { scUserRef } from "./artistIndex";
import { DAY, openTable } from "./discoCache";
import { discoPost, scPaced } from "./discoData";
import {
  candidateScore,
  decideLinks,
  isrcCandidates,
  libraryCandidates,
  mbLinksOf,
  mergeCandidates,
  recordEvidence,
  searchCandidates,
  spotifyIdsFromProfiles,
  userMatchesName,
  wikidataPairs,
} from "./linking";
import { parseSoundcloudSlug } from "./names";

const RECHECK_MS = 30 * DAY;
const PROFILE_TTL = 30 * DAY;
const MB_HIT_TTL = 90 * DAY;
const MB_MISS_TTL = 30 * DAY;
const WD_TTL = 30 * DAY;
const SEARCH_TTL = 14 * DAY;
const SLUG_TTL = 30 * DAY;
const DETAILS_TTL = 14 * DAY;
const SEARCH_CAP = 150;
const SC_ONLY_CAP = 300;
// MusicBrainz answers about one artist a second; the rest wait for the next run.
const MB_ARTIST_CAP = 500;
const MAX_FAILS = 5;
const CHECKPOINT_MS = 30 * 1000;

const listOf = (d) => (d && d.collection ? d.collection : Array.isArray(d) ? d : []);
const spotifyUrl = (id) => `https://open.spotify.com/artist/${id}`;
const soundcloudUrl = (slug) => `https://soundcloud.com/${slug}`;
const byAffinity = (a, b) => b.trackIds.size - a.trackIds.size || a.name.localeCompare(b.name);

/**
 * @param {object} o
 * @param {Map} o.artists artist index (buildArtistIndex().artists)
 * @param {Array} o.isrcPairs buildArtistIndex().isrcPairs
 * @param {Map<string, object>} o.stored saved discoArtists records (links, checkedAt, searchedAt, review)
 * @param {function} o.scFetch SoundCloud fetcher for the DiscoSearch backend
 * @param {string} o.discoApi base URL of the MusicBrainz / Wikidata routes
 * @param {number} [o.limit] only the top N Spotify artists by tracks in your library
 * @param {boolean} [o.force] ignore the monthly re-check window
 * @returns {Promise<{autoLinks: Map, review: Map, names: Map, checked: string[], searched: string[], stats: object}>}
 *   Stamp `checked` artists with checkedAt and `searched` ones with searchedAt once the results are saved.
 */
export async function runLinkPipeline({
  artists,
  isrcPairs,
  stored,
  scFetch,
  discoApi,
  spotifyWebApi,
  spotifyRetry,
  limit,
  force,
  onProgress,
  cancelRef,
}) {
  const started = Date.now();
  const cancelled = () => !!(cancelRef && cancelRef.current);
  const progress = (step, done, total) => onProgress && onProgress({ phase: "link", step, done, total });
  const stats = {
    targets: 0,
    soundcloudOnly: 0,
    calls: { soundcloud: 0, musicbrainz: 0, wikidata: 0, spotify: 0 },
    failures: {},
  };

  const linkedTo = new Map();
  const dismissed = new Map();
  stored.forEach((d, key) => {
    (d.sc || []).forEach((s) => linkedTo.set(String(s.id), key));
    if (Array.isArray(d.dismissed) && d.dismissed.length) dismissed.set(key, new Set(d.dismissed.map(String)));
  });
  const settled = (key) => {
    const d = stored.get(key);
    return !!(d && ((d.sc && d.sc.length) || d.notOnSc));
  };
  const recent = (key, field) => {
    const at = (stored.get(key) || {})[field];
    return typeof at === "number" && Date.now() - at < RECHECK_MS;
  };
  const evidenceDue = (key) => force || !recent(key, "checkedAt");
  const searchDue = (key) => force || !recent(key, "searchedAt");

  // Unlinked Spotify artists, most tracks first. The evidence passes take the
  // ones not checked this month; the name search works through all of them.
  const spAll = Array.from(artists.values())
    .filter((a) => a.spotifyId && !settled(a.key))
    .sort(byAffinity)
    .slice(0, limit || Infinity);
  const spTargets = spAll.filter((a) => evidenceDue(a.key));
  const targetKeys = new Set(spTargets.map((a) => a.key));
  stats.targets = spTargets.length;

  const raw = [];
  const names = new Map();
  const nameOf = (key) => (artists.get(key) || {}).name || names.get(key) || "";

  // Accounts already up for review stay in play, so new evidence adds to them.
  stored.forEach((d, key) => {
    if (settled(key) || !Array.isArray(d.review)) return;
    d.review.forEach((c) => c && c.user && raw.push({ spKey: key, user: c.user, evidence: (c.evidence || []).slice() }));
  });

  // Pass 1: your own libraries (names, shared tracks, ISRCs). Free.
  const instant = [...libraryCandidates(artists), ...isrcCandidates(isrcPairs, artists)].filter((c) =>
    targetKeys.has(c.spKey)
  );
  raw.push(...instant);

  // SoundCloud-only artists worth checking: with a limit, only the ones that
  // already look like one of the target artists.
  const instantUsers = new Set(instant.map((c) => String(c.user.id)));
  const scOnly = Array.from(artists.values())
    .filter((a) => !a.spotifyId && a.scUsers.length && !linkedTo.has(a.scUsers[0].id) && evidenceDue(a.key))
    .filter((a) => !limit || instantUsers.has(a.scUsers[0].id))
    .sort(byAffinity)
    .slice(0, SC_ONLY_CAP);
  stats.soundcloudOnly = scOnly.length;

  const [profiles, mbUrls, mbArtists, wd, searches, slugs, scUserDetails] = await Promise.all([
    openTable("sc-profiles"),
    openTable("mb-urls"),
    openTable("mb-artists"),
    openTable("wikidata"),
    openTable("sc-search"),
    openTable("sc-slugs"),
    openTable("sc-users"),
  ]);
  const flush = () =>
    Promise.all([profiles, mbUrls, mbArtists, wd, searches, slugs, scUserDetails].map((t) => t.flush()));
  // Save the lookups as the run goes, so an interrupted run resumes from them.
  let savedAt = Date.now();
  const checkpoint = async () => {
    if (Date.now() - savedAt < CHECKPOINT_MS) return;
    savedAt = Date.now();
    await flush();
  };

  // SoundCloud calls stop after repeated failures (e.g. an older backend
  // without the DiscoSearch routes) instead of failing hundreds of times.
  const scCall = async (pass, path) => {
    if ((stats.failures[pass] || 0) >= MAX_FAILS) return undefined;
    try {
      stats.calls.soundcloud += 1;
      const res = await scPaced(() => scFetch(path));
      stats.failures[pass] = 0;
      return res;
    } catch (e) {
      const res = e && e.response;
      // SoundCloud's own 404 (a deleted account) is an answer; an HTML 404
      // from a backend without the route is a failure.
      if (res && res.status === 404 && res.data && typeof res.data === "object") return null;
      stats.failures[pass] = (stats.failures[pass] || 0) + 1;
      return undefined;
    }
  };

  // Artists whose evidence a failed lookup left incomplete stay due.
  const incomplete = new Set();

  const profileIds = async (user) => {
    const hit = profiles.get(user.id, PROFILE_TTL);
    if (hit) return hit.spotifyIds;
    const urn = user.urn || `soundcloud:users:${user.id}`;
    const res = await scCall("profiles", `/soundcloud/users/${encodeURIComponent(urn)}/web-profiles`);
    if (res === undefined) return null;
    const ids = res === null ? [] : spotifyIdsFromProfiles(res);
    profiles.set(user.id, { spotifyIds: ids });
    return ids;
  };

  // The account at a SoundCloud URL: null when there's none, undefined when the lookup failed.
  const resolveSlug = async (slug) => {
    const hit = slugs.get(slug, SLUG_TTL);
    if (hit) return hit.user;
    const res = await scCall(
      "resolve",
      `/soundcloud/resolve?url=${encodeURIComponent(soundcloudUrl(slug))}`
    );
    if (res === undefined) return undefined;
    const user = res && res.kind === "user" && res.id != null ? scUserRef(res) : null;
    slugs.set(slug, { user });
    return user;
  };

  // Spotify artists outside your library that a SoundCloud-only artist points
  // to: fetched once for their names, so the link can be checked by name.
  const outside = new Map();
  const outsideNames = async () => {
    const ids = Array.from(outside.keys()).filter((id) => !names.has(`sp:${id}`));
    for (let i = 0; i < ids.length; i += 50) {
      const batch = ids.slice(i, i + 50);
      try {
        stats.calls.spotify += 1;
        const res = await spotifyRetry(() => spotifyWebApi.getArtists(batch));
        (res.artists || []).forEach((a) => a && a.id && names.set(`sp:${a.id}`, a.name));
      } catch (e) {
        console.warn("DiscoSearch: artist name lookup failed", e && e.message);
      }
    }
  };
  // Pair a SoundCloud user with a Spotify artist id from some record.
  const pairFromSoundcloud = (spotifyId, user, strongEvidence, weakEvidence, unambiguous) => {
    const key = `sp:${spotifyId}`;
    const inLibrary = artists.get(key);
    if (inLibrary && !inLibrary.spotifyId) return;
    if (inLibrary && settled(key)) return;
    if (!inLibrary && limit) return;
    if (!inLibrary) {
      if (!outside.has(spotifyId)) outside.set(spotifyId, []);
      outside.get(spotifyId).push({ user, strongEvidence, weakEvidence, unambiguous });
      return;
    }
    const agree = userMatchesName(user, inLibrary.name);
    raw.push({ spKey: key, user, evidence: [unambiguous || agree ? strongEvidence : weakEvidence] });
  };

  // Pass 2: links on SoundCloud profiles.
  const profileUsers = new Map();
  const profileKeys = new Map();
  const addProfileUser = (user, key) => {
    const id = String(user.id);
    profileUsers.set(id, user);
    if (!profileKeys.has(id)) profileKeys.set(id, new Set());
    profileKeys.get(id).add(key);
  };
  instant.forEach((c) => addProfileUser(c.user, c.spKey));
  scOnly.forEach((a) => addProfileUser(a.scUsers[0], a.key));
  let done = 0;
  for (const [id, user] of profileUsers) {
    if (cancelled()) break;
    progress("SoundCloud profiles", done++, profileUsers.size);
    const ids = await profileIds(user);
    if (ids === null) profileKeys.get(id).forEach((key) => incomplete.add(key));
    (ids || []).forEach((sid) => pairFromSoundcloud(sid, user, "profile", "profileLink", false));
    await checkpoint();
  }
  progress("SoundCloud profiles", profileUsers.size, profileUsers.size);

  // Pass 3: MusicBrainz, from both sides.
  const urlToKey = new Map();
  spTargets.forEach((a) => urlToKey.set(spotifyUrl(a.spotifyId), a.key));
  scOnly.forEach((a) => {
    const slug = parseSoundcloudSlug(a.scUsers[0].permalinkUrl) || (a.scUsers[0].permalink || "").toLowerCase();
    if (/^[a-z0-9_-]{1,64}$/.test(slug)) urlToKey.set(soundcloudUrl(slug), a.key);
  });
  const mbFresh = (url) => {
    const e = mbUrls.get(url);
    if (!e) return null;
    return Date.now() - e.at < (e.mbids.length ? MB_HIT_TTL : MB_MISS_TTL) ? e : null;
  };
  const pendingUrls = Array.from(urlToKey.keys()).filter((u) => !mbFresh(u));
  for (let i = 0; i < pendingUrls.length && !cancelled(); i += 50) {
    progress("MusicBrainz", i, pendingUrls.length);
    const batch = pendingUrls.slice(i, i + 50);
    try {
      stats.calls.musicbrainz += 1;
      const res = await discoPost(discoApi, "/discosearch/mb/urls", { urls: batch });
      const found = new Map((res.results || []).map((r) => [r.url, r.artists.map((x) => x.id)]));
      batch.forEach((u) => mbUrls.set(u, { mbids: found.get(u) || [] }));
    } catch (e) {
      stats.failures.musicbrainz = (stats.failures.musicbrainz || 0) + 1;
      if (stats.failures.musicbrainz >= MAX_FAILS) break;
    }
    await checkpoint();
  }
  const neededMbids = new Set();
  urlToKey.forEach((key, url) => {
    const e = mbFresh(url);
    if (e) e.mbids.forEach((id) => !mbArtists.get(id, MB_HIT_TTL) && neededMbids.add(id));
  });
  const mbidList = Array.from(neededMbids).slice(0, MB_ARTIST_CAP);
  stats.mbDeferred = neededMbids.size - mbidList.length;
  for (let i = 0; i < mbidList.length && !cancelled(); i += 10) {
    progress("MusicBrainz", i, mbidList.length);
    const batch = mbidList.slice(i, i + 10);
    try {
      stats.calls.musicbrainz += 1;
      const res = await discoPost(discoApi, "/discosearch/mb/artists", { mbids: batch });
      (res.artists || []).forEach((a) => mbArtists.set(a.id, { name: a.name, urls: a.urls, genres: a.genres }));
      (res.missing || []).forEach((id) => mbArtists.set(id, { name: "", urls: [], genres: [] }));
    } catch (e) {
      stats.failures.musicbrainz = (stats.failures.musicbrainz || 0) + 1;
      if (stats.failures.musicbrainz >= MAX_FAILS) break;
    }
    await checkpoint();
  }
  done = 0;
  for (const [url, key] of urlToKey) {
    if (cancelled()) break;
    progress("Matching accounts", done++, urlToKey.size);
    const e = mbFresh(url);
    if (!e || !e.mbids.length) continue;
    const a = artists.get(key);
    for (const mbid of e.mbids) {
      const mb = mbArtists.get(mbid);
      if (!mb) continue;
      const links = mbLinksOf(mb);
      if (a.spotifyId) {
        const unambiguous = e.mbids.length === 1 && links.spotifyIds.length <= 1;
        for (const slug of links.slugs) {
          const user = await resolveSlug(slug);
          if (user === undefined) incomplete.add(key);
          if (!user) continue;
          raw.push({
            spKey: key,
            user,
            evidence: [recordEvidence("musicbrainz", unambiguous, userMatchesName(user, a.name))],
          });
        }
      } else {
        const unambiguous = e.mbids.length === 1 && links.spotifyIds.length === 1;
        links.spotifyIds.forEach((id) =>
          pairFromSoundcloud(id, a.scUsers[0], "musicbrainz", "mbAmbiguous", unambiguous)
        );
      }
    }
    await checkpoint();
  }

  // Pass 4: Wikidata, for whatever MusicBrainz didn't settle.
  const strongSoFar = () => {
    const m = mergeCandidates(raw, { dismissed, linkedTo });
    return new Set(Array.from(m.entries()).filter(([, l]) => l.some((c) => c.strong)).map(([k]) => k));
  };
  const strongBeforeWd = strongSoFar();
  let strong = strongBeforeWd;
  const wdSp = spTargets.filter((a) => !strong.has(a.key) && !wd.get(`sp:${a.spotifyId}`, WD_TTL));
  const wdSc = scOnly.filter((a) => {
    const slug = (a.scUsers[0].permalink || "").toLowerCase();
    return /^[a-z0-9_-]{1,64}$/.test(slug) && !wd.get(`sc:${slug}`, WD_TTL);
  });
  for (let i = 0; i < Math.max(wdSp.length, wdSc.length) && !cancelled(); i += 300) {
    progress("Wikidata", i, Math.max(wdSp.length, wdSc.length));
    const sp = wdSp.slice(i, i + 300).map((a) => a.spotifyId);
    const sc = wdSc.slice(i, i + 300).map((a) => a.scUsers[0].permalink.toLowerCase());
    try {
      stats.calls.wikidata += 1;
      const res = await discoPost(discoApi, "/discosearch/wikidata", { spotifyIds: sp, soundcloudSlugs: sc });
      const pairs = wikidataPairs(res.pairs);
      const bySp = new Map();
      const bySc = new Map();
      pairs.forEach((p) => {
        if (!bySp.has(p.spotifyId)) bySp.set(p.spotifyId, []);
        bySp.get(p.spotifyId).push(p);
        if (!bySc.has(p.slug)) bySc.set(p.slug, []);
        bySc.get(p.slug).push(p);
      });
      sp.forEach((id) => wd.set(`sp:${id}`, { pairs: bySp.get(id) || [] }));
      sc.forEach((slug) => wd.set(`sc:${slug}`, { pairs: bySc.get(slug) || [] }));
    } catch (e) {
      stats.failures.wikidata = (stats.failures.wikidata || 0) + 1;
      if (stats.failures.wikidata >= MAX_FAILS) break;
    }
    await checkpoint();
  }
  done = 0;
  for (const a of spTargets) {
    if (cancelled()) break;
    progress("Matching accounts", done++, spTargets.length);
    const e = wd.get(`sp:${a.spotifyId}`);
    if (!e) continue;
    for (const p of e.pairs) {
      const user = await resolveSlug(p.slug);
      if (user === undefined) incomplete.add(a.key);
      if (user) {
        raw.push({
          spKey: a.key,
          user,
          evidence: [recordEvidence("wikidata", p.unique, userMatchesName(user, a.name))],
        });
      }
    }
    await checkpoint();
  }
  scOnly.forEach((a) => {
    const e = wd.get(`sc:${(a.scUsers[0].permalink || "").toLowerCase()}`);
    if (e) e.pairs.forEach((p) => pairFromSoundcloud(p.spotifyId, a.scUsers[0], "wikidata", "wdAmbiguous", p.unique));
  });

  // Spotify artists outside your library: check names, then pair.
  if (outside.size && !cancelled()) {
    await outsideNames();
    outside.forEach((list, spotifyId) => {
      const key = `sp:${spotifyId}`;
      const name = names.get(key);
      if (!name) return;
      list.forEach(({ user, strongEvidence, weakEvidence, unambiguous }) => {
        const agree = userMatchesName(user, name);
        raw.push({ spKey: key, user, evidence: [unambiguous || agree ? strongEvidence : weakEvidence] });
      });
    });
  }

  // Pass 5: SoundCloud search by name, verified against each match's profile.
  // Searches cached on this device cost nothing; each run makes up to
  // SEARCH_CAP new ones, so the search works through everyone over a few runs.
  strong = strongSoFar();
  const unlinked = spAll.filter((a) => !strong.has(a.key) && searchDue(a.key) && a.name.trim());
  const cachedSearch = (a) => !!searches.get(a.name.trim().toLowerCase(), SEARCH_TTL);
  const toSearch = [
    ...unlinked.filter(cachedSearch),
    ...unlinked.filter((a) => !cachedSearch(a)).slice(0, limit ? limit : SEARCH_CAP),
  ];
  const searched = [];
  done = 0;
  for (const a of toSearch) {
    if (cancelled()) break;
    progress("SoundCloud search", done++, toSearch.length);
    const q = a.name.trim();
    let hit = searches.get(q.toLowerCase(), SEARCH_TTL);
    if (!hit) {
      const res = await scCall("search", `/soundcloud/search/users?q=${encodeURIComponent(q)}&limit=20`);
      if (res === undefined) continue;
      hit = { users: listOf(res).filter((u) => u && u.id != null).map(scUserRef) };
      searches.set(q.toLowerCase(), hit);
    }
    let lookupsOk = true;
    for (const c of searchCandidates(a, hit.users).slice(0, 3)) {
      const ids = await profileIds(c.user);
      if (ids === null) lookupsOk = false;
      // A profile pointing at a different Spotify artist is someone else.
      if (ids && ids.length && !ids.includes(a.spotifyId)) continue;
      raw.push({ ...c, evidence: ids && ids.includes(a.spotifyId) ? ["exactName", "profile"] : ["exactName"] });
    }
    if (lookupsOk) searched.push(a.key);
    await checkpoint();
  }
  progress("SoundCloud search", toSearch.length, toSearch.length);

  const merged = mergeCandidates(raw, { dismissed, linkedTo });
  const { autoLinks, review } = decideLinks(merged, nameOf);

  // Accurate follower and upload counts for the accounts you'll review (the
  // copies embedded in tracks can't be trusted). Deleted accounts drop out.
  const needDetails = [];
  review.forEach((list) => list.slice(0, 3).forEach((c) => c.user.followers == null && needDetails.push(c.user)));
  const details = new Map();
  done = 0;
  for (const user of needDetails) {
    if (cancelled()) break;
    progress("Account details", done++, needDetails.length);
    if (details.has(user.id)) continue;
    const hit = scUserDetails.get(user.id, DETAILS_TTL);
    if (hit) {
      details.set(user.id, hit.user);
      continue;
    }
    const urn = user.urn || `soundcloud:users:${user.id}`;
    const res = await scCall("details", `/soundcloud/users/${encodeURIComponent(urn)}`);
    if (res === undefined) continue;
    const ref = res && res.id != null ? scUserRef(res) : null;
    scUserDetails.set(user.id, { user: ref });
    details.set(user.id, ref);
    await checkpoint();
  }
  review.forEach((list, key) => {
    const next = list
      .filter((c) => !details.has(c.user.id) || details.get(c.user.id))
      .map((c) => {
        const d = details.get(c.user.id);
        if (!d) return c;
        const user = { ...c.user, ...d };
        return { ...c, user, score: candidateScore(c.evidence, user.followers) };
      })
      .sort((x, y) => y.score - x.score);
    if (next.length) review.set(key, next);
    else review.delete(key);
  });

  // An artist counts as checked once every evidence pass answered for it; a
  // run that lost a source or was stopped leaves everyone due.
  const lost = (passes) => passes.some((p) => (stats.failures[p] || 0) >= MAX_FAILS);
  const keyToUrl = new Map(Array.from(urlToKey.entries()).map(([url, key]) => [key, url]));
  const evidenceDone = (a) => {
    if (incomplete.has(a.key)) return false;
    const url = keyToUrl.get(a.key);
    const e = url && mbFresh(url);
    if (url && !(e && e.mbids.every((id) => mbArtists.get(id, MB_HIT_TTL)))) return false;
    if (a.spotifyId) return strongBeforeWd.has(a.key) || !!wd.get(`sp:${a.spotifyId}`, WD_TTL);
    const slug = (a.scUsers[0].permalink || "").toLowerCase();
    return !/^[a-z0-9_-]{1,64}$/.test(slug) || !!wd.get(`sc:${slug}`, WD_TTL);
  };
  const degraded = lost(["profiles", "musicbrainz", "wikidata", "resolve"]);
  const checked = cancelled() || degraded ? [] : [...spTargets, ...scOnly].filter(evidenceDone).map((a) => a.key);
  const searchedOk = lost(["search", "profiles"]) ? [] : searched;
  await flush();

  const byEvidence = {};
  merged.forEach((list) => {
    const seen = new Set();
    list.forEach((c) => c.evidence.forEach((e) => seen.add(e)));
    seen.forEach((e) => (byEvidence[e] = (byEvidence[e] || 0) + 1));
  });
  stats.byEvidence = byEvidence;
  stats.autoLinked = autoLinks.size;
  stats.autoLinkedInScope = Array.from(autoLinks.keys()).filter((k) => targetKeys.has(k)).length;
  stats.review = review.size;
  stats.unmatched = spTargets.filter((a) => !autoLinks.has(a.key) && !review.has(a.key)).length;
  stats.checked = checked.length;
  stats.searched = searchedOk.length;
  stats.ms = Date.now() - started;
  stats.cancelled = cancelled();
  stats.degraded = degraded;

  return { autoLinks, review, names, checked, searched: searchedOk, stats };
}

/** MusicBrainz genres for artists, from the cached lookups (no network). */
export async function cachedMbGenres(artists) {
  const [mbUrls, mbArtists] = await Promise.all([openTable("mb-urls"), openTable("mb-artists")]);
  const out = new Map();
  artists.forEach((a) => {
    const url = a.spotifyId
      ? spotifyUrl(a.spotifyId)
      : a.scUsers[0] && a.scUsers[0].permalink
      ? soundcloudUrl(a.scUsers[0].permalink.toLowerCase())
      : null;
    const e = url && mbUrls.get(url);
    if (!e || e.mbids.length !== 1) return;
    const mb = mbArtists.get(e.mbids[0]);
    if (mb && mb.genres && mb.genres.length) out.set(a.key, mb.genres);
  });
  return out;
}
