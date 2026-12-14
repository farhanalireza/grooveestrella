import test from 'node:test';
import assert from 'node:assert/strict';
import { recordingCredits } from '../src/lib/songDetails.js';
import { addRecent, chartArtists } from '../src/lib/discovery.js';

test('production and writing credits use distinct named contributors', () => {
  const producer = { type: 'producer', artist: { name: 'Jo' } };
  const work = { relations: [{ type: 'composer', artist: { name: 'Lou' } }] };
  assert.deepEqual(recordingCredits({ relations: [producer, producer, { work }, { type: 'wikidata' }] }), [
    { role: 'producer', names: 'Jo' }, { role: 'composer', names: 'Lou' }
  ]);
  assert.deepEqual(recordingCredits({}), []);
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
