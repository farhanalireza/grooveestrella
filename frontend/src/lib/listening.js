export function art(item) {
  return item?.image || item?.coverArt || item?.cover || item?.images?.[0]?.url || item?.url || "";
}

export function monthlyLogs(entries) {
  const groups = new Map();
  for (const entry of entries) {
    const day = String(entry.date || entry.listened_date || "").slice(0, 10);
    if (!/^\d{4}-\d\d-\d\d$/.test(day)) continue;
    const date = new Date(day);
    if (!Number.isFinite(+date) || date.toISOString().slice(0, 10) !== day) continue;
    const key = day.slice(0, 7);
    if (!groups.has(key)) groups.set(key, { key, entries: [], days: new Set(), artists: new Set() });
    const month = groups.get(key);
    month.entries.push(entry);
    month.days.add(day);
    const artist = entry.targetType === "artist" ? entry.title : entry.subtitle;
    if (typeof artist === "string" && artist.trim()) month.artists.add(artist.trim().toLowerCase());
  }
  return [...groups.values()].sort((a, b) => b.key.localeCompare(a.key));
}

export function topTags(items) {
  const counts = new Map();
  for (const item of items) {
    const raw = item.genres || item.genre || item.primaryGenre || [];
    const tags = (Array.isArray(raw) ? raw : [raw]).map(t => (typeof t === "string" ? t : t?.name || "").trim().toLowerCase());
    for (const tag of new Set(tags.filter(Boolean))) counts.set(tag, (counts.get(tag) || 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1]).slice(0, 4);
}

export function topCredits(items) {
  const counts = new Map();
  for (const item of items) {
    const raw = item.artist || item.artists;
    const names = (Array.isArray(raw) ? raw : [raw]).map(a => (typeof a === 'string' ? a : a?.name)?.trim());
    for (const name of new Set(names)) {
      if (name && name !== 'Unknown Artist') counts.set(name, (counts.get(name) || 0) + 1);
    }
  }
  return [...counts].sort((a, b) => b[1] - a[1]).slice(0, 4);
}
