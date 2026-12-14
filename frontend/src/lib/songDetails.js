// MusicBrainz stores production roles on recordings and writing roles on linked works.
export function recordingCredits(recording) {
  const rows = recording.relations || [];
  const relations = [...rows, ...rows.flatMap(row => row.work?.relations || [])];
  const groups = new Map();
  for (const rel of relations) {
    if (!rel.artist?.name || !rel.type) continue;
    const role = rel.attributes?.length ? rel.type + ' · ' + rel.attributes.join(', ') : rel.type;
    if (!groups.has(role)) groups.set(role, new Set());
    groups.get(role).add(rel.artist.name);
  }
  return Array.from(groups, ([role, names]) => ({ role, names: [...names].join(', ') }));
}

export async function loadLyrics({ title, artist, album, duration }, signal) {
  const params = new URLSearchParams({ track_name: title, artist_name: artist });
  if (album) params.set('album_name', album);
  if (duration > 0) params.set('duration', String(Math.round(duration / 1000)));
  const response = await fetch('https://lrclib.net/api/get?' + params, { signal });
  if (response.status === 404) return 'No lyrics available for this recording.';
  if (!response.ok) throw new Error('Lyrics unavailable');
  const data = await response.json();
  if (data.instrumental) return 'Instrumental';
  return data.plainLyrics || data.syncedLyrics?.replace(/\[\d+:\d+(?:\.\d+)?\]/g, '').trim() || 'No lyrics available for this recording.';
}

export const moods = [
  ['Dreamy', '#bda3ff'], ['Euphoric', '#ffb056'], ['Bittersweet', '#ff91ab'],
  ['Restless', '#fe785a'], ['Peaceful', '#77dcca'], ['Nostalgic', '#95baff'],
];
