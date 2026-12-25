const test = require('node:test');
const assert = require('node:assert/strict');
const youtubeRoute = require('./youtube');

const videoId = 'LjEvYcep_A4';
const video = { items: [{ snippet: { title: 'Red Rocks', description: 'Live set' } }] };
const list = '0:00 A - One\n2:00 B - Two\n3:10 C - Three\n4:00 D - Four\n1:00:01 E - Five';
const thread = (text) => ({ snippet: { topLevelComment: { snippet: { textDisplay: text, likeCount: 8, authorChannelId: 'unused' } } } });

async function get(route, v = videoId) {
  const res = {
    statusCode: 200,
    status(code) { this.statusCode = code; return this; },
    json(data) { this.body = data; },
  };
  await route({ query: { v } }, res);
  return { status: res.statusCode, body: res.body };
}

test('rejects malformed IDs and missing configuration without calling Google', async () => {
  let calls = 0;
  const request = () => { calls++; };
  const route = youtubeRoute(request, 'fixture');
  for (const v of ['', [videoId], 'https://youtu.be/' + videoId, 'abc&x=12345']) {
    assert.equal((await get(route, v)).status, 400);
  }
  assert.equal((await get(youtubeRoute(request, ''))).status, 503);
  assert.equal(calls, 0);
});

test('reads at most three pages in order, returning only timestamp-rich plain text and likes', async () => {
  const calls = [];
  const route = youtubeRoute(async (opts) => {
    calls.push(opts);
    if (calls.length === 1) return { status: 200, body: video };
    const items = [thread('0:00 1:00 2:00 3:00 Awesome!')];
    if (calls.length === 4) items.push(thread(list));
    return { status: 200, body: { items, nextPageToken: 'page' + calls.length } };
  }, 'fixture');
  assert.deepEqual(await get(route), {
    status: 200, body: { title: 'Red Rocks', description: 'Live set', comments: [{ text: list, likes: 8 }] },
  });
  assert.equal(calls[0].qs.id, videoId);
  assert.deepEqual(calls.slice(1).map((c) => c.qs.pageToken), [undefined, 'page2', 'page3']);
  for (const { qs } of calls.slice(1)) {
    assert.equal(qs.videoId, videoId);
    assert.equal(qs.textFormat, 'plainText');
    assert.equal(qs.order, 'relevance');
  }
});

test('disabled comments leave the video description available; other errors do not leak upstream details', async () => {
  const route = (reason) => youtubeRoute(async ({ qs }) => qs.id
    ? { status: 200, body: video }
    : { status: 403, body: { error: { message: 'sensitive', errors: [{ reason }] } } }, 'fixture');
  assert.equal((await get(route('commentsDisabled'))).body.description, 'Live set');
  const failed = await get(route('quotaExceeded'));
  assert.equal(failed.body.warning, 'quota_exceeded');
  assert.doesNotMatch(JSON.stringify(failed), /sensitive|fixture/);
  assert.equal((await get(youtubeRoute(async () => ({ status: 200, body: { items: [] } }), 'fixture'))).status, 404);
});

test('overlapping lookups keep their own results and a burst cannot spend unbounded quota', async () => {
  let calls = 0;
  const route = youtubeRoute(async ({ qs }) => {
    calls++;
    if (qs.id) return { status: 200, body: { items: [{ snippet: { title: qs.id } }] } };
    return { status: 200, body: { items: [thread(`${list} ${qs.videoId}`)] } };
  }, 'fixture');
  const results = await Promise.all(Array.from({ length: 20 }, (_, i) => get(route, String(i).padStart(11, '0'))));
  assert.ok(results.some((r) => r.status === 429));
  assert.equal(calls, 2 * results.filter((r) => r.status === 200).length);
  for (const { body } of results.filter((r) => r.status === 200)) {
    assert.equal(body.comments[0].text, `${list} ${body.title}`);
  }
});
