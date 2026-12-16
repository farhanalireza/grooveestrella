import { artistLocation } from './places.js';

// MusicBrainz uses the same life-span fields for people, groups and other entities.
export function artistProfile(artist) {
  const type = (artist?.artistType || artist?.type || '').trim().toLowerCase();
  const isPerson = ['person', 'solo', 'solo artist'].includes(type);
  const isGroup = !isPerson && (['group', 'band', 'choir', 'orchestra'].includes(type) || artist?.isGroup === true);
  const label = isPerson ? 'Solo artist' : type === 'choir' ? 'Choir' : type === 'orchestra' ? 'Orchestra'
    : isGroup ? 'Band' : type === 'character' ? 'Character' : 'Artist';
  const { begin, end, ended } = artist?.lifeSpan || {};
  const hasEnded = !!(end || ended || artist?.endArea);
  const startLabel = isPerson ? 'Born' : isGroup ? 'Formed' : 'Began';
  const endLabel = isPerson ? 'Died' : isGroup ? 'Disbanded' : 'Ended';
  const startPlace = artist?.beginArea;
  const endPlace = artist?.endArea;
  const location = artistLocation(artist);
  const history = [];
  if (begin || startPlace) history.push({ label: startLabel, year: begin?.slice(0, 4), place: startPlace });
  if (hasEnded) history.push({
    label: isPerson && !end && !endPlace ? 'Deceased' : endLabel,
    year: end?.slice(0, 4), place: endPlace,
  });
  const facts = [];
  if (begin) facts.push({ label: startLabel, value: begin });
  if (startPlace) facts.push({ label: isPerson ? 'Birthplace' : isGroup ? 'Formed in' : 'Origin', value: startPlace, place: true });
  if (location && location !== startPlace) facts.push({ label: 'Associated area', value: location, place: true });
  if (isPerson && artist.gender) facts.push({ label: 'Gender', value: artist.gender });
  if (end) facts.push({ label: endLabel, value: end });
  else if (hasEnded && !endPlace) facts.push({ label: 'Status', value: isPerson ? 'Deceased' : endLabel });
  if (endPlace) facts.push({ label: isPerson ? 'Place of death' : isGroup ? 'Disbanded in' : 'Ended in', value: endPlace, place: true });
  return { label, isPerson, isGroup, hasEnded, history, facts, location };
}

// MusicBrainz links a person to a group in the forward direction.
export function membershipSections(artist, profile) {
  if (!profile.isPerson && !profile.isGroup) return [];
  const people = new Map();
  for (const rel of artist?.memberships || []) {
    if (rel.direction !== (profile.isPerson ? 'forward' : 'backward')) continue;
    const current = !rel.ended && !rel.end;
    const existing = people.get(rel.artist.id);
    if (!existing || current || (!existing.current && rel.end > existing.end)) {
      people.set(rel.artist.id, { id: rel.artist.id, name: rel.artist.name, end: rel.end, current });
    }
  }
  const entries = [...people.values()];
  if (profile.isPerson) return [{ title: 'Band memberships', entries }];
  const finalDate = artist.lifeSpan?.end;
  const inLineup = member => member.current || (finalDate && member.end &&
    member.end.slice(0, finalDate.length) >= finalDate.slice(0, member.end.length));
  return [
    { title: profile.hasEnded ? 'Final lineup' : 'Current members', entries: entries.filter(inLineup) },
    { title: 'Former members', entries: entries.filter(member => !inLineup(member)) },
  ];
}
