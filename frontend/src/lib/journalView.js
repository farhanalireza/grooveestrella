export const formats = {
  artist: { label: 'Artist', color: '#a785f5' },
  album: { label: 'Album', color: '#ea9261' },
  track: { label: 'Song', color: '#49bca8' },
};

export function formatOf(entry) {
  const value = (entry.targetType || entry.type || '').toLowerCase();
  if (value === 'song' || value === 'recording') return 'track';
  if (value === 'release' || value === 'release-group') return 'album';
  return Object.hasOwn(formats, value) ? value : 'unknown';
}

export function scoreOf(entry) {
  const points = entry.ratingSystem === 'score' && entry.numericalScore > 0
    ? Number(entry.numericalScore) / 10 : Number(entry.rating);
  return points > 0 && points <= 10 ? points : 0;
}

export function cloudScore(row) {
  const ratingSystem = row?.rating_type === 'score' ? 'score' : 'stars';
  const value = Number(row?.score) || 0;
  return { ratingSystem, rating: ratingSystem === 'score' ? value / 10 : value,
    numericalScore: ratingSystem === 'score' ? value : value * 10 };
}

export function mergeJournal(cloud, local) {
  const key = entry => entry.targetId ? formatOf(entry) + ':' + entry.targetId : entry.id;
  const seen = new Set();
  return [...cloud, ...local].filter(entry => {
    const id = key(entry);
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

export function entryDay(entry) {
  const raw = entry.date || entry.createdAt;
  if (!raw) return '';
  const date = new Date(raw);
  return Number.isFinite(+date) ? date.toISOString().slice(0, 10) : '';
}

export function journalView(entries, { query = '', type = 'all', mode = 'all', mood = 'all', sort = 'newest' }) {
  const needle = query.trim().toLowerCase();
  return entries.filter(entry => {
    const kind = formatOf(entry);
    if (type !== 'all' && kind !== type) return false;
    if (mood !== 'all' && entry.mood !== mood) return false;
    if (mode === 'reviewed' && !entry.review?.trim()) return false;
    if (mode === 'rated' && !scoreOf(entry)) return false;
    if (mode === 'logs' && entry.review?.trim()) return false;
    return !needle || [entry.title, entry.subtitle, entry.review, entry.mood, formats[kind]?.label,
      ...(Array.isArray(entry.tags) ? entry.tags.map(tag => tag?.name || tag) : [])]
      .some(value => String(value || '').toLowerCase().includes(needle));
  }).sort((a, b) => {
    if (sort === 'highest' && scoreOf(a) !== scoreOf(b)) return scoreOf(b) - scoreOf(a);
    const order = entryDay(a).localeCompare(entryDay(b)) || (a.createdAt || 0) - (b.createdAt || 0);
    return sort === 'oldest' ? order : -order;
  });
}
