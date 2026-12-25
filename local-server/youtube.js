// Fetch public video metadata and just the top-level comments likely to be
// tracklists. The client applies the same parser it uses for a manual paste.
const API = 'https://youtube.googleapis.com/youtube/v3/';
const STAMP = /(?:^|[^\d:])\d{1,2}(?::[0-5]\d){1,2}(?![\d:])/g;

function failure({ status, body }) {
  const reason = body?.error?.errors?.[0]?.reason;
  if (status === 429 || reason === 'quotaExceeded' || reason === 'dailyLimitExceeded') return 'quota_exceeded';
  if (reason === 'commentsDisabled') return 'comments_disabled';
  return 'youtube_unavailable';
}

module.exports = function youtubeRoute(requestJson, key) {
  // Bound this public route's use of the project quota per server process.
  // Allow a short burst, then replenish one four-call lookup per minute.
  let budget = 8;
  let last = Date.now();
  return async (req, res) => {
    const id = req.query.v;
    if (typeof id !== 'string' || !/^[\w-]{11}$/.test(id)) return res.status(400).json({ error: 'invalid_video_id' });
    if (!key) return res.status(503).json({ error: 'youtube_not_configured' });
    const now = Date.now();
    budget = Math.min(8, budget + (now - last) / 60000);
    last = now;
    if (budget < 1) return res.status(429).json({ error: 'rate_limited' });
    budget--;

    const get = (path, qs) => requestJson({
      url: API + path,
      qs: { part: 'snippet', ...qs },
      headers: { 'X-Goog-Api-Key': key },
      followRedirect: false,
      timeout: 5000,
    });
    try {
      const video = await get('videos', { id, fields: 'items(snippet(title,description))' });
      if (video.status !== 200 || !Array.isArray(video.body?.items)) {
        return res.status(502).json({ error: failure(video) });
      }
      const snippet = video.body.items[0]?.snippet;
      if (!snippet) return res.status(404).json({ error: 'video_not_found' });
      const result = { title: snippet.title, description: snippet.description || '', comments: [] };
      let pageToken;
      for (let page = 0; page < 3; page++) {
        const response = await get('commentThreads', {
          videoId: id, order: 'relevance', textFormat: 'plainText', maxResults: 100,
          fields: 'nextPageToken,items(snippet(topLevelComment(snippet(textDisplay,likeCount))))',
          ...(pageToken ? { pageToken } : {}),
        });
        if (response.status !== 200 || !Array.isArray(response.body?.items)) {
          // A description or an earlier page can still have a usable list.
          result.warning = failure(response);
          break;
        }
        for (const item of response.body.items) {
          const comment = item.snippet?.topLevelComment?.snippet;
          const text = comment?.textDisplay;
          if (typeof text === 'string' && (text.match(STAMP) || []).length >= 5) {
            result.comments.push({ text, likes: comment.likeCount || 0 });
          }
        }
        pageToken = response.body.nextPageToken;
        if (!pageToken) break;
      }
      return res.json(result);
    } catch {
      // Never forward request objects or upstream errors containing credentials.
      return res.status(502).json({ error: 'youtube_unavailable' });
    }
  };
};
