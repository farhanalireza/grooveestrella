import test from 'node:test';
import assert from 'node:assert/strict';
import { loadListenOrder } from '../src/services/listenOrder.js';

test('mobile orders only studio albums, even for curated IDs and empty discographies', async () => {
  const artist = { name: 'Singer' };
  const page = async () => ({ groups: [
    { id: 'new', 'primary-type': 'Album', 'first-release-date': '2024' },
    { id: 'old', 'primary-type': 'Album', 'first-release-date': '1985-03' },
    { id: 'ep', 'primary-type': 'EP' }, { id: 'single', 'primary-type': 'Single' },
    { id: 'live', 'primary-type': 'Album', 'secondary-types': ['Live'] },
    { id: 'comp', 'primary-type': 'Album', 'secondary-types': ['Compilation'] },
  ] });
  const order = await loadListenOrder(artist, page);
  assert.deepEqual(order.releases.map(r => r.id), ['old', 'new']);
  const curated = await loadListenOrder(artist, page, ['live', 'new', 'ep']);
  assert.deepEqual(curated.releases.map(r => r.id), ['new', 'old']);
  assert.deepEqual((await loadListenOrder(artist, async () => ({ groups: [] }))).releases, []);
});
