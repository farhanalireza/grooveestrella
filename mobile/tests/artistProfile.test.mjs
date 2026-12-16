import test from 'node:test';
import assert from 'node:assert/strict';
import { artistProfile, membershipSections } from '../src/services/artistProfile.js';
import { artistLocation, artistPlaces, placeLabel } from '../src/services/places.js';

test('mobile country labels and place details work without Intl.DisplayNames', () => {
  assert.deepEqual(placeLabel('London, GB'), { prefix: 'London,', name: 'United Kingdom', code: 'GB' });
  assert.equal(placeLabel('United States').code, 'US');
  assert.equal(placeLabel('US').name, 'United States');
  assert.equal(placeLabel('JP').name, 'Japan');
  assert.equal(artistLocation({ country: 'GB', area: 'United Kingdom' }), 'United Kingdom');
  assert.equal(artistLocation({ area: 'São Paulo', country: 'BR' }), 'São Paulo, Brazil');
});

test('mobile profiles separate band members from a person’s memberships', () => {
  const artist = {
    ...artistPlaces({ country: 'GB', 'begin-area': { name: 'Liverpool' } }),
    lifeSpan: { begin: '1960', end: '1970' },
    memberships: [
      { artist: { id: '1' }, direction: 'forward' },
      { artist: { id: '2' }, direction: 'backward', end: '1962' },
      { artist: { id: '3' }, direction: 'backward', end: '1970-04' },
    ],
  };
  const band = artistProfile({ ...artist, artistType: 'Group' });
  const solo = artistProfile({ ...artist, artistType: 'Person' });
  assert.deepEqual(band.facts.map(f => f.label), ['Formed', 'Formed in', 'Associated area', 'Disbanded']);
  assert.deepEqual(solo.facts.map(f => f.label), ['Born', 'Birthplace', 'Associated area', 'Died']);
  const sections = profile => membershipSections(artist, profile).map(s => [s.title, s.entries.map(m => m.id)]);
  assert.deepEqual(sections(band), [['Final lineup', ['3']], ['Former members', ['2']]]);
  assert.deepEqual(sections(solo), [['Band memberships', ['1']]]);
  assert.deepEqual(sections(artistProfile({})), []);
});
