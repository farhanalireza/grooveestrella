import test from 'node:test';
import assert from 'node:assert/strict';
import { loadLyrics, recordingCredits } from '../src/lib/songDetails.js';
import { addRecent, chartArtists } from '../src/lib/discovery.js';

test('production and writing credits use distinct named contributors', () => {
  const producer = { type: 'producer', artist: { name: 'Jo' } };
  const work = { relations: [{ type: 'composer', artist: { name: 'Lou' } }] };
  assert.deepEqual(recordingCredits({ relations: [producer, producer, { work }, { type: 'wikidata' }] }), [
    { role: 'producer', names: 'Jo' }, { role: 'composer', names: 'Lou' }
  ]);
  assert.deepEqual(recordingCredits({}), []);
});

test('lyrics request uses seconds and handles instrumental, missing and timed lyrics', async t => {
  const song = { title: 'Heat & Light', artist: 'Mira', album: 'Sun', duration: 210000 };
  let reply;
  t.mock.method(globalThis, 'fetch', async url => {
    const params = new URL(url).searchParams;
    assert.equal(params.get('duration'), '210');
    assert.equal(params.get('track_name'), song.title);
    return reply;
  });
  reply = Response.json({ syncedLyrics: '[00:01.50]First line\n[00:05.50]Second line' });
  assert.equal(await loadLyrics(song), 'First line\nSecond line');
  reply = Response.json({ instrumental: true });
  assert.equal(await loadLyrics(song), 'Instrumental');
  reply = new Response(null, { status: 404 });
  assert.match(await loadLyrics(song), /No lyrics/);
  reply = new Response(null, { status: 503 });
  await assert.rejects(loadLyrics(song));
});

test('search history deduplicates within categories and keeps the newest eight', () => {
  let history = [];
  for (let n = 1; n <= 10; n++) history = addRecent(history, { query: 'Artist ' + n, type: 'artist' });
  history = addRecent(history, { query: 'artist 9', type: 'artist' });
  history = addRecent(history, { query: 'artist 9', type: 'album' });
  assert.equal(history.length, 8);
  assert.deepEqual(history.slice(0, 3).map(item => item.query), ['artist 9', 'artist 9', 'Artist 10']);
  assert.equal(history.filter(item => item.query.toLowerCase() === 'artist 9').length, 2);
});

test('chart suggestions preserve rank and discard missing or repeated artists', () => {
  assert.deepEqual(chartArtists({ feed: { results: [{artistName:'Mira'}, {}, {artistName:'Jo'}, {artistName:'Mira'}] } }), ['Mira', 'Jo']);
  assert.deepEqual(chartArtists({}), []);
});
