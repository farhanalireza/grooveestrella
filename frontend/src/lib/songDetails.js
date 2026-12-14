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

export const moods = [
  ['Dreamy', '#bda3ff'], ['Euphoric', '#ffb056'], ['Bittersweet', '#ff91ab'],
  ['Restless', '#fe785a'], ['Peaceful', '#77dcca'], ['Nostalgic', '#95baff'],
];
