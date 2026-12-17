import React from "react";
import { getScAnalysis, getScAnalysisBulk, saveScAnalysis, saveScBpmOverride } from "../../utils/scAnalysis";
import { isLikelySet } from "../../utils/soundcloudCrates";

// SoundCloud allows an app roughly 1,500 streams a day, and analysis is the
// only thing that streams. The queue pauses at 90% so one big crate can't use
// up the day; Resume continues to the cap, and a second Resume past it.
export const STREAM_CAP = 1500;
const STREAMS_PREFIX = "keytrack_sc_streams_";
const dayKey = () => {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
};
const streamsKey = () => `${STREAMS_PREFIX}${dayKey()}`;
const resumeKey = () => `${STREAMS_PREFIX}resume_${dayKey()}`;
const readInt = (k) => {
  try {
    return parseInt(window.localStorage.getItem(k) || "0", 10) || 0;
  } catch (e) {
    return 0;
  }
};
const writeInt = (k, n) => {
  try {
    window.localStorage.setItem(k, String(n));
  } catch (e) {
    // private mode: the guard just doesn't persist across reloads
  }
};
export const streamsToday = () => readInt(streamsKey());
const streamLimit = () => {
  const resumes = readInt(resumeKey());
  return resumes >= 2 ? Infinity : resumes === 1 ? STREAM_CAP : Math.floor(STREAM_CAP * 0.9);
};
// Drop counters from earlier days.
try {
  const keep = new Set([streamsKey(), resumeKey()]);
  Object.keys(window.localStorage)
    .filter((k) => k.startsWith(STREAMS_PREFIX) && !keep.has(k))
    .forEach((k) => window.localStorage.removeItem(k));
} catch (e) {
  // ignore
}

// A single-worker FIFO queue that lazily computes our key/BPM for SoundCloud
// tracks (SoundCloud has none). Enqueuing never blocks playback; results fill
// in live and cache to Firestore so a track is only ever analyzed once for the
// whole app. Shared by the standalone SoundCloud crate view and the combined
// multi-source browser.
//
// Returns:
//   analysis  { [urn]: {status:'loading'} | {isLikelySet} | {camelot,key,bpm} | {error} }
//   enqueue(track)      queue one track for analysis
//   enqueueAll(tracks)  queue many (e.g. "Analyze crate")
export function useScAnalysisQueue(scFetch) {
  const [analysis, setAnalysis] = React.useState({});
  const queueRef = React.useRef([]); // FIFO of tracks awaiting analysis
  const seenRef = React.useRef(new Set()); // urns already queued/done (dedupe)
  const processingRef = React.useRef(false);
  // For the global progress indicator: track metadata (urn -> {urn,title,
  // artist}) and a {done,total} counter for the CURRENT run, reset to 0/0 when
  // the queue drains so the next batch starts fresh (not a cumulative session
  // total).
  const metaRef = React.useRef({});
  const totalRef = React.useRef(0);
  const doneRef = React.useRef(0);
  const [progress, setProgress] = React.useState({ done: 0, total: 0 });
  const [streamsUsed, setStreamsUsed] = React.useState(streamsToday);
  const [paused, setPaused] = React.useState(false);
  const pausedRef = React.useRef(false);

  const trackUrn = (t) => t.urn || String(t.id);

  const processQueue = React.useCallback(() => {
    if (processingRef.current || pausedRef.current) return;
    processingRef.current = true;
    (async () => {
      while (queueRef.current.length) {
        const t = queueRef.current.shift();
        const urn = trackUrn(t);
        let result = await getScAnalysis(urn); // shared cache first
        if (!result) {
          if (streamsToday() >= streamLimit()) {
            // Out of today's budget: keep the track queued until Resume.
            queueRef.current.unshift(t);
            pausedRef.current = true;
            setPaused(true);
            break;
          }
          writeInt(streamsKey(), streamsToday() + 1);
          setStreamsUsed(streamsToday());
          try {
            const tid = t.id || t.urn;
            result = await scFetch(
              `/soundcloud/analyze?track_id=${encodeURIComponent(tid)}` +
                `&duration=${t.duration || 0}` +
                `&genre=${encodeURIComponent(t.genre || "")}`
            );
            // Cache successes AND terminal "unavailable" verdicts (a
            // SoundCloud-only track won't become analyzable) so we don't re-hit
            // the API for them.
            if (result && !result.isLikelySet && (result.camelot || result.unavailable)) {
              saveScAnalysis(urn, result);
            }
          } catch (e) {
            // A thrown error is now only a genuine/transient failure — the
            // backend returns 200 for expected "unavailable" tracks. Capture the
            // reason so the marker can show why.
            const data = e && e.response && e.response.data;
            const reason =
              (data && (data.reason || data.scMessage || data.error)) ||
              (e && e.message) ||
              null;
            result = { error: true, reason };
          }
        }
        setAnalysis((a) => ({ ...a, [urn]: result || { error: true } }));
        doneRef.current += 1;
        setProgress({ done: doneRef.current, total: totalRef.current });
        // Allow a retry only for genuine failures or an analyzed-but-no-key
        // result — NOT for terminal `unavailable` verdicts.
        if (
          !result ||
          result.error ||
          (!result.camelot && !result.isLikelySet && !result.unavailable)
        ) {
          seenRef.current.delete(urn);
        }
      }
      processingRef.current = false;
      // Paused runs keep their counter so the indicator can show where it stopped.
      if (pausedRef.current) return;
      // Run drained — reset the counter so the next batch starts at 0/0.
      totalRef.current = 0;
      doneRef.current = 0;
      setProgress({ done: 0, total: 0 });
    })();
  }, [scFetch]);

  const resume = React.useCallback(() => {
    writeInt(resumeKey(), readInt(resumeKey()) + 1);
    pausedRef.current = false;
    setPaused(false);
    processQueue();
  }, [processQueue]);

  const enqueue = React.useCallback(
    (t) => {
      const urn = trackUrn(t);
      if (seenRef.current.has(urn)) return; // already queued/done
      seenRef.current.add(urn);
      if (isLikelySet(t.duration)) {
        setAnalysis((a) => ({ ...a, [urn]: { isLikelySet: true } }));
        return;
      }
      metaRef.current[urn] = {
        urn,
        title: t.title || "",
        artist: (t.user && t.user.username) || "",
      };
      setAnalysis((a) => ({ ...a, [urn]: { status: "loading" } }));
      queueRef.current.push(t);
      totalRef.current += 1;
      setProgress({ done: doneRef.current, total: totalRef.current });
      processQueue();
    },
    [processQueue]
  );

  // Enqueue many tracks fast: bulk-read the shared cache in PARALLEL up front,
  // paint cache hits instantly, and only feed the cache MISSES into the
  // single-worker server queue. (Going through enqueue() one-by-one would do N
  // serial cache reads — slow for an already-analyzed crate.)
  const enqueueAll = React.useCallback(
    async (tracks) => {
      const fresh = [];
      (tracks || []).forEach((t) => {
        const urn = trackUrn(t);
        if (seenRef.current.has(urn)) return;
        seenRef.current.add(urn);
        if (isLikelySet(t.duration)) {
          setAnalysis((a) => ({ ...a, [urn]: { isLikelySet: true } }));
        } else {
          fresh.push(t);
        }
      });
      if (!fresh.length) return;

      const cached = await getScAnalysisBulk(fresh.map(trackUrn));
      const misses = [];
      const hitUpdates = {};
      fresh.forEach((t) => {
        const urn = trackUrn(t);
        if (cached[urn]) {
          hitUpdates[urn] = cached[urn];
        } else {
          misses.push(t);
          hitUpdates[urn] = { status: "loading" };
          metaRef.current[urn] = {
            urn,
            title: t.title || "",
            artist: (t.user && t.user.username) || "",
          };
        }
      });
      setAnalysis((a) => ({ ...a, ...hitUpdates }));

      if (misses.length) {
        misses.forEach((t) => queueRef.current.push(t));
        totalRef.current += misses.length;
        setProgress({ done: doneRef.current, total: totalRef.current });
        processQueue();
      }
    },
    [processQueue]
  );

  // Apply a user's manual BPM correction: update the live map (so the row
  // re-renders immediately) and persist it to the shared cache. null clears it.
  const setBpmOverride = React.useCallback((urn, bpm) => {
    setAnalysis((a) => {
      const cur = a[urn];
      if (!cur) return a;
      return {
        ...a,
        [urn]: { ...cur, bpmOverride: bpm == null ? null : Math.round(bpm) },
      };
    });
    saveScBpmOverride(urn, bpm);
  }, []);

  const streams = React.useMemo(
    () => ({ used: streamsUsed, cap: STREAM_CAP, paused }),
    [streamsUsed, paused]
  );

  return {
    analysis,
    enqueue,
    enqueueAll,
    setBpmOverride,
    meta: metaRef.current,
    progress,
    streams,
    resume,
  };
}
