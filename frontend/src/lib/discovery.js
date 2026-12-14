export const genres = [
  ['Indie Rock', '#8c253f', '#ff916f'], ['Jazz', '#3c298e', '#76a2ff'],
  ['R&B', '#882362', '#ed8fd9'], ['Electronic', '#145060', '#4cd2ae'],
  ['Hip Hop', '#843416', '#ffb63d'], ['Ambient', '#374176', '#ae94ff'],
  ['Classic Rock', '#672436', '#fc785d'], ['Synthpop', '#6e329e', '#59a4ec'],
  ['Post-Punk', '#254556', '#5c9e87'], ['Soul', '#912354', '#e7994a'],
];
export const picks = ['Sade', 'Daft Punk', 'Radiohead', 'Björk', 'Stevie Wonder', 'The Cure'];
export const historyKey = 'groove_recent_music';
export const chartUrl = 'https://rss.marketingtools.apple.com/api/v2/us/music/most-played/25/songs.json';

export function chartArtists(data) {
  return [...new Set((data?.feed?.results || []).map(item => item.artistName).filter(Boolean))].slice(0, 8);
}

export function addRecent(list, entry) {
  return [entry, ...list.filter(item => item.type !== entry.type ||
    item.query.toLowerCase() !== entry.query.toLowerCase())].slice(0, 8);
}
