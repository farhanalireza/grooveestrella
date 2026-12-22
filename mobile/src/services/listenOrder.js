// MusicBrainz marks live albums, compilations, soundtracks, remixes and other
// non-studio releases with secondary types. Never infer an album from a missing type.
function isStudioAlbum(release) {
  const primary = release['primary-type'] ?? release.primaryType;
  const secondary = release['secondary-types'] ?? release.secondaryTypes ?? [];
  return primary?.toLowerCase() === 'album' && secondary.length === 0 &&
    (!release.typeCategory || release.typeCategory.toLowerCase() === 'album');
}

// Curators can supply release-group IDs in database order. Unlisted releases follow by date.
export function buildListenOrder(releases, curatedIds = []) {
  const byId = new Map();
  for (const release of releases) {
    if (!release?.id || byId.has(release.id) || !isStudioAlbum(release)) continue;
    const raw = String(release.releaseDate || release['first-release-date'] || '');
    const date = /^\d{4}(-\d{2}){0,2}$/.test(raw) ? raw : String(release.releaseYear || '');
    const year = /^[1-9]\d{3}/.test(date) ? date.slice(0, 4) : null;
    byId.set(release.id, {
      id: release.id,
      title: release.title || release.name || 'Untitled',
      artwork: release.coverArt || release.image || release.url || `https://coverartarchive.org/release-group/${release.id}/front-250`,
      type: 'Studio album',
      date: year ? date : '',
      year,
    });
  }
  const curated = [];
  for (const id of curatedIds) {
    if (byId.has(id)) curated.push(byId.get(id));
    byId.delete(id);
  }
  const chronological = [...byId.values()].sort((a, b) =>
    (a.date || 'unknown').localeCompare(b.date || 'unknown') || a.title.localeCompare(b.title, 'en')
  );
  return { releases: [...curated, ...chronological], curated: curated.length > 0 };
}

// Page through albums independently of the mixed, title-deduplicated discography.
export async function loadListenOrder(artist, fetchPage, curatedIds = []) {
  const releases = [];
  let incomplete = false;
  let offset = 0;
  while (true) {
    try {
      const { groups, total } = await fetchPage(offset);
      if (!Array.isArray(groups)) throw new Error('Missing album data');
      releases.push(...groups);
      offset += groups.length;
      if (offset >= total || total == null) break;
      if (!groups.length) { incomplete = true; break; }
    } catch (error) {
      if (offset === 0) throw error;
      incomplete = true;
      break;
    }
  }
  return { artistName: artist.name, incomplete, ...buildListenOrder(releases, curatedIds) };
}
