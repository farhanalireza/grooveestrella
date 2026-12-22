// Curators can supply release-group IDs in database order. Unlisted releases follow by date.
export function buildListenOrder(releases, curatedIds = []) {
  const byId = new Map();
  for (const release of releases) {
    if (!release?.id || byId.has(release.id)) continue;
    const raw = String(release.releaseDate || release['first-release-date'] || '');
    const date = /^\d{4}(-\d{2}){0,2}$/.test(raw) ? raw : String(release.releaseYear || '');
    const year = /^[1-9]\d{3}/.test(date) ? date.slice(0, 4) : null;
    byId.set(release.id, {
      id: release.id,
      title: release.title || release.name || 'Untitled',
      artwork: release.coverArt || release.image || release.url || `https://coverartarchive.org/release-group/${release.id}/front-250`,
      type: release.primaryType || release['primary-type'] || 'Album',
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

// Fetch later MusicBrainz pages only when someone opens Listen Order.
export async function loadListenOrder(artist, fetchPage, curatedIds = []) {
  const releases = [...(artist.allReleases || artist.discography || artist.albums || [])];
  let offset = artist.releaseGroupOffset || 0;
  let incomplete = false;
  while (offset > 0 && offset < artist.releaseGroupCount) {
    try {
      const page = await fetchPage(offset);
      if (!page?.length) { incomplete = true; break; }
      releases.push(...page);
      offset += page.length;
    } catch {
      incomplete = true;
      break;
    }
  }
  return { artistName: artist.name, incomplete, ...buildListenOrder(releases, curatedIds) };
}
