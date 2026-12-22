import test from 'node:test';
import assert from 'node:assert/strict';
import { buildListenOrder, loadListenOrder } from '../src/lib/listenOrder.js';

test('listen order respects full dates, partial dates and unknown years without mutating the artist page', () => {
  const source = [
    { id: 'b', releaseDate: '2010-12-01' },
    { id: 'unknown', releaseDate: 'invalid' },
    { id: 'a', releaseDate: '2010-03' },
    { id: 'early', releaseYear: 1988, title: 'Debut', image: 'front.jpg' },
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
  const items = [{ id: 'a', releaseYear: 1999 }, { id: 'b', releaseYear: 2005 }, { id: 'c', releaseYear: 2011 }];
  const order = buildListenOrder(items, ['c', 'deleted', 'b', 'b']);
  assert.equal(order.curated, true);
  assert.deepEqual(order.releases.map(r => r.id), ['c', 'b', 'a']);
  assert.equal(buildListenOrder(items, ['deleted']).curated, false);
});

test('earlier releases from later pages are sorted in and repeated release groups appear once', async () => {
  const artist = { name: 'Band', releaseGroupCount: 102, releaseGroupOffset: 100,
    allReleases: [{ id: 'b', title: 'Later', releaseDate: '2015' }] };
  const data = await loadListenOrder(artist, async offset => {
    assert.equal(offset, 100);
    return [{ id: 'a', title: 'Debut', 'first-release-date': '1998-02', 'primary-type': 'EP' }, { id: 'b' }];
  });
  assert.deepEqual(data.releases.map(r => r.id), ['a', 'b']);
  assert.equal(data.releases[0].type, 'EP');
  assert.equal(data.incomplete, false);
  const interrupted = await loadListenOrder(artist, async () => { throw new Error('Network unavailable'); });
  assert.equal(interrupted.incomplete, true);
  assert.equal(interrupted.releases.length, 1);
});
