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

// Older web logs store a rounded rating alongside the original hundred-point score.
export function scoreOf(entry) {
  if (!entry) return 0;
  const legacy = entry.system === 'score' || entry.ratingSystem === 'score' || entry.rating_type === 'score';
  const raw = legacy ? entry.numericalScore ?? entry.score : null;
  const points = raw != null ? Number(raw) / 10 : Number(entry.rating ?? entry.score ?? entry);
  return points > 0 && points <= 10 ? Math.round(points * 10) / 10 : 0;
}

export function cloudScore(row) {
  return { rating: scoreOf(row) };
}

export function communityScore(summary) {
  const value = summary?.avg_rating_10 ?? (summary?.normalized_score_100 != null
    ? Number(summary.normalized_score_100) / 10 : summary?.avg_stars);
  return value > 0 ? Number(value).toFixed(1) : null;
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
