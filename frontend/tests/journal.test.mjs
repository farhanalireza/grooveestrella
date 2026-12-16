import test from 'node:test';
import assert from 'node:assert/strict';
import { cloudScore, entryDay, formatOf, journalView, mergeJournal, scoreOf } from '../src/lib/journalView.js';

const entries = [
  { targetId:'same', targetType:'artist', title:'Mira', date:'2026-10-02', review:'Stunning', ...cloudScore({ rating_type:'score', score:94 }) },
  { targetId:'same', targetType:'album', date:'2026-11-22', ...cloudScore({ rating_type:'stars', score:9 }) },
  { targetId:'same', targetType:'song', date:'2026-09-11', review:'Favourite verse', mood:'Bright' },
];

test('an artist, album and song with the same ID remain distinct', () => {
  assert.deepEqual(mergeJournal([entries[0]], entries).map(formatOf), ['artist','album','track']);
  assert.equal(formatOf({}), 'unknown');
});

test('compare scores on a common scale without losing hundred-point precision', () => {
  assert.equal(scoreOf(entries[0]), 9.4);
  assert.equal(scoreOf(entries[1]), 9);
  assert.equal(scoreOf(entries[2]), 0);
  assert.deepEqual(journalView(entries, {sort:'highest'}).map(scoreOf), [9.4,9,0]);
});

test('oldest and newest preserve chronology across month boundaries', () => {
  assert.deepEqual(journalView(entries, {sort:'oldest'}).map(formatOf), ['track','artist','album']);
  assert.deepEqual(journalView(entries, {}).map(formatOf), ['album','artist','track']);
  assert.equal(entryDay({date:'2026-01-01'}), '2026-01-01');
  assert.equal(entryDay({date:'invalid'}), '');
});

test('rating, review, entity and mood filters compose', () => {
  assert.deepEqual(journalView(entries, {mode:'rated'}).map(formatOf), ['album','artist']);
  assert.deepEqual(journalView(entries, {mode:'reviewed',query:'verse',type:'track',mood:'Bright'}), [entries[2]]);
  assert.deepEqual(journalView(entries, {mode:'logs'}), [entries[1]]);
});

test('slider ratings survive local and cloud saves in tenths', () => {
  for (const score of [0.1, 4, 7.9, 9.8, 10]) {
    assert.equal(scoreOf({ score }), score);
    assert.equal(scoreOf({ rating: score }), score);
    assert.deepEqual(cloudScore({ rating_type: 'stars', score: String(score) }), { rating: score });
  }
  assert.equal(scoreOf({ score: 79 }), 0);
  assert.equal(scoreOf(null), 0);
});

test('older web logs prefer the precise score over the rounded rating', () => {
  assert.equal(scoreOf({ system: 'score', score: 98 }), 9.8);
  assert.equal(scoreOf({ ratingSystem: 'score', numericalScore: 79, rating: 8 }), 7.9);
  assert.equal(scoreOf({ ratingSystem: 'stars', numericalScore: 80, rating: 8 }), 8);
  assert.equal(scoreOf({ system: 'score', score: 5 }), 0.5);
  assert.equal(scoreOf(7), 7);
});
