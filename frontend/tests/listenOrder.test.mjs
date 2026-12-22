import test from 'node:test';
import assert from 'node:assert/strict';
import { buildListenOrder, loadListenOrder } from '../src/lib/listenOrder.js';

test('listen order respects full dates, partial dates and unknown years without mutating the artist page', () => {
  const source = [
    { primaryType: 'Album', id: 'b', releaseDate: '2010-12-01' },
    { primaryType: 'Album', id: 'unknown', releaseDate: 'invalid' },
    { primaryType: 'Album', id: 'a', releaseDate: '2010-03' },
    { primaryType: 'Album', id: 'early', releaseYear: 1988, title: 'Debut', image: 'front.jpg' },
  ];
  const { releases, curated } = buildListenOrder(source);
  assert.deepEqual(releases.map(r => r.id), ['early', 'a', 'b', 'unknown']);
  assert.equal(releases[0].artwork, 'front.jpg');
  assert.equal(releases[0].year, '1988');
  assert.equal(releases.at(-1).year, null);
  assert.equal(source[0].id, 'b');
  assert.equal(curated, false);
});

test('an ordered list of release IDs takes priority, ignoring stale and duplicate IDs', () => {
  const items = [{ primaryType: 'Album', id: 'a', releaseYear: 1999 }, { primaryType: 'Album', id: 'b', releaseYear: 2005 }, { primaryType: 'Album', id: 'c', releaseYear: 2011 }];
  const order = buildListenOrder(items, ['c', 'deleted', 'b', 'b']);
  assert.equal(order.curated, true);
  assert.deepEqual(order.releases.map(r => r.id), ['c', 'b', 'a']);
  assert.equal(buildListenOrder(items, ['deleted']).curated, false);
});

test('only studio albums qualify, including when excluded IDs are curated', () => {
  const others = ['Live', 'Remix', 'Compilation', 'Soundtrack', 'DJ-mix', 'Demo'].map(type => ({
    id: type, 'primary-type': 'Album', 'secondary-types': [type],
  }));
  const order = buildListenOrder([
    ...others, { id: 'single', 'primary-type': 'Single' }, { id: 'ep', primaryType: 'EP' },
    { id: 'unknown' }, { id: 'mix', primaryType: 'Album', secondaryTypes: ['Remix'] },
    { id: 'studio', 'primary-type': 'Album', 'secondary-types': [] },
  ], ['ep', 'single', 'Live', 'unknown']);
  assert.deepEqual(order.releases.map(r => r.id), ['studio']);
  assert.equal(order.curated, false);
});

test('pagination skips non-studio releases and orders earlier albums from later pages', async () => {
  const artist = { name: 'Band' };
  const first = { groups: [{ id: 'b', 'primary-type': 'Album', 'first-release-date': '2015' },
    { id: 'live', 'primary-type': 'Album', 'secondary-types': ['Live'] }], total: 4 };
  const data = await loadListenOrder(artist, async offset => {
    if (!offset) return first;
    assert.equal(offset, 2);
    return { groups: [{ id: 'a', 'first-release-date': '1998-02', 'primary-type': 'Album' },
      { id: 'b', 'primary-type': 'Album' }], total: 4 };
  });
  assert.deepEqual(data.releases.map(r => r.id), ['a', 'b']);
  assert.equal(data.incomplete, false);
  const interrupted = await loadListenOrder(artist, async offset => {
    if (!offset) return first;
    throw new Error('Network unavailable');
  });
  assert.equal(interrupted.incomplete, true);
  assert.equal(interrupted.releases.length, 1);
});
