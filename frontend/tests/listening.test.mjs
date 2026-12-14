import test from 'node:test';
import assert from 'node:assert/strict';
import { monthlyLogs, topTags, topCredits } from '../src/lib/listening.js';

test('journal months preserve calendar days, group credits and skip invalid dates', () => {
  const months = monthlyLogs([
    { date: '2024-02-29', subtitle: 'FKA twigs' },
    { listened_date: '2024-02-29T23:10:00-04:00', targetType: 'artist', title: 'FKA Twigs' },
    { date: '2024-03-01' }, { date: '2023-02-29' }, {},
  ]);
  assert.deepEqual(months.map(m => m.key), ['2024-03', '2024-02']);
  assert.equal(months[1].entries.length, 2);
  assert.equal(months[1].days.size, 1);
  assert.equal(months[1].artists.size, 1);
  assert.deepEqual(monthlyLogs([]), []);
});

test('saved tags count each genre once per item', () => {
  assert.deepEqual(topTags([{ genres: ['Soul', 'soul', {name:'Pop'}] }, { genre: 'SOUL' }, {}]),
    [['soul', 2], ['pop', 1]]);
});

test('artist breakdown includes collaborations without double counting a credit', () => {
  assert.deepEqual(topCredits([{ artist: 'Mia' }, { artists: ['Joe', {name:'Mia'}, 'Joe'] }, {}, {artist:'Unknown Artist'}]),
    [['Mia', 2], ['Joe', 1]]);
});
