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

/**
 * Determine whether a member stayed until the band disbanded (Final Lineup)
 * vs left before the band ended (Former Members).
 */
export function wasMemberInFinalLineup(member, lifeSpan) {
  const bandEnd = lifeSpan?.end ? String(lifeSpan.end).trim() : "";
  const periods =
    Array.isArray(member?.periods) && member.periods.length > 0
      ? member.periods
      : [{ begin: member?.begin, end: member?.end, ended: member?.ended }];

  // 1. If any tenure was never marked ended in MusicBrainz, they stayed until disbandment
  if (periods.some((p) => !p.ended && !p.end)) {
    return true;
  }

  // 2. Otherwise inspect the member's latest end date
  const latestEnd = periods
    .map((p) => (p.end ? String(p.end).trim() : ""))
    .filter(Boolean)
    .sort()
    .pop();

  if (!latestEnd || !bandEnd) {
    return false;
  }

  // Compare only the precision both dates provide (e.g. 1970 vs 1970-04).
  const precision = Math.min(latestEnd.length, bandEnd.length);
  return latestEnd.slice(0, precision) >= bandEnd.slice(0, precision);
}
