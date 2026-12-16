import test from 'node:test';
import assert from 'node:assert/strict';
import { tenPointReview } from '../src/services/ratings.js';

test('legacy five-point reviews convert only once and preserve notes', () => {
  const review = tenPointReview({ rating: 4, comment: 'On repeat' });
  assert.deepEqual(review, { rating: 8, ratingScale: 10, comment: 'On repeat' });
  assert.deepEqual(tenPointReview(review), review);
  assert.equal(tenPointReview({ rating: 5 }).rating, 10);
  assert.equal(tenPointReview({ comment: 'No score' }).rating, 0);
});

test('new ratings keep their original scale even below five', () => {
  for (const rating of [0, 0.1, 3.9, 5, 7.9, 9.8, 10]) {
    assert.equal(tenPointReview({ rating, ratingScale: 10 }).rating, rating);
  }
});
