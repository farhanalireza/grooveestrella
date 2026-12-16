import test from 'node:test';
import assert from 'node:assert/strict';
import { artistProfile, wasMemberInFinalLineup } from '../src/lib/artistProfile.js';
import { artistLocation, artistPlaces, artistSummary, countryName, entitySubtitle, placeLabel } from '../src/lib/places.js';

test('country labels expand codes, preserve full places and select the matching SVG', () => {
  assert.deepEqual(placeLabel('London, GB'), { prefix: 'London,', name: 'United Kingdom', code: 'GB' });
  assert.equal(placeLabel('United Kingdom').code, 'GB');
  assert.equal(placeLabel('uk').code, 'GB');
  assert.equal(countryName('US'), 'United States');
  assert.equal(countryName('JP'), 'Japan');
  assert.equal(countryName('XW'), 'Worldwide');
  assert.equal(countryName('XE'), 'Europe');
  assert.equal(countryName('SU'), 'Soviet Union');
  assert.equal(artistLocation({ area: 'Boston, Massachusetts', country: 'US' }), 'Boston, Massachusetts, United States');
  assert.equal(artistLocation({ area: 'United Kingdom', country: 'GB' }), 'United Kingdom');
  assert.equal(artistLocation({ area: 'Cork' }), 'Cork');
  assert.equal(countryName('Montréal, CA'), 'Montréal, Canada');
  const summary = artistSummary({ beginArea: 'Liverpool', area: 'United Kingdom', country: 'GB' });
  assert.equal(summary, 'Liverpool · United Kingdom');
  assert.equal(placeLabel(summary).code, 'GB');
  assert.equal(artistLocation({ country: 'Global' }), '');
});

test('solo facts preserve independent birthplace, associated area and place of death', () => {
  const places = artistPlaces({
    area: { name: 'Seattle', 'iso-3166-1-codes': ['US'] },
    'begin-area': { name: 'Tacoma' }, 'end-area': { name: 'Paris' },
  });
  const profile = artistProfile({ ...places, type: 'Person', gender: 'Female', lifeSpan: { begin: '1940-03', end: '2014' } });
  assert.equal(profile.label, 'Solo artist');
  assert.deepEqual(profile.facts.map(({ label, value }) => [label, value]), [
    ['Born', '1940-03'], ['Birthplace', 'Tacoma'], ['Associated area', 'Seattle, United States'],
    ['Gender', 'Female'], ['Died', '2014'], ['Place of death', 'Paris'],
  ]);
});

test('bands use formation and disbandment details even for incomplete dates', () => {
  const profile = artistProfile({ type: 'Group', gender: 'Male', lifeSpan: { ended: true },
    ...artistPlaces({ begin_area: { name: 'Liverpool' }, area: { name: 'United Kingdom' }, country: 'GB' }) });
  assert.deepEqual(profile.facts.map(f => f.label), ['Formed in', 'Associated area', 'Status']);
  assert.equal(profile.facts.at(-1).value, 'Disbanded');
  assert.equal(profile.label, 'Band');
  assert.equal(wasMemberInFinalLineup({ end: '1970' }, { end: '1970-04' }), true);
  assert.equal(wasMemberInFinalLineup({ end: '1968' }, { end: '1970-04' }), false);
  assert.equal(artistProfile({ type: 'Choir' }).label, 'Choir');
  assert.equal(artistProfile({ type: 'Orchestra' }).isGroup, true);
});

test('unknown types and incomplete profiles do not imply a birth, death or active career', () => {
  assert.deepEqual(artistProfile({}).facts, []);
  assert.deepEqual(artistProfile({ type: 'Person', lifeSpan: { ended: true } }).facts, [{ label: 'Status', value: 'Deceased' }]);
  assert.deepEqual(artistProfile({ type: 'Other', lifeSpan: { begin: '1996' } }).facts, [{ label: 'Began', value: '1996' }]);
  assert.equal(entitySubtitle({ type: 'artist', title: 'IT', artist_credit: 'IT' }), '');
  assert.equal(entitySubtitle({ type: 'artist', data: { location: 'Liverpool' } }), 'Liverpool');
  assert.equal(entitySubtitle({ type: 'track', artist_credit: 'IT' }), 'IT');
});
