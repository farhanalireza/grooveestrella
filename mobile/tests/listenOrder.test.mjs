import test from 'node:test';
import assert from 'node:assert/strict';
import { loadListenOrder } from '../src/services/listenOrder.js';

test('mobile listen order uses the album fallback, supports curation and handles empty catalogs', async () => {
  const artist = { albums: [{ id: 'new', releaseYear: 2024 }, { id: 'old', releaseDate: '1985-03' }] };
  const order = await loadListenOrder(artist);
  assert.deepEqual(order.releases.map(r => r.id), ['old', 'new']);
  const curated = await loadListenOrder(artist, null, ['new']);
  assert.deepEqual(curated.releases.map(r => r.id), ['new', 'old']);
  assert.deepEqual((await loadListenOrder({})).releases, []);
});
