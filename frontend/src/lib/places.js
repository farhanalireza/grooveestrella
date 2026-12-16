import { countries } from 'country-flag-icons';

const regions = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' });
const aliases = { UK: 'GB', USA: 'US', 'U.S.': 'US', 'U.K.': 'GB', 'UNITED STATES OF AMERICA': 'US' };
const special = {
  XW: 'Worldwide', XE: 'Europe', XU: 'Unknown', ZZ: 'Unknown', SU: 'Soviet Union',
  YU: 'Yugoslavia', CS: 'Serbia and Montenegro', DD: 'East Germany', XC: 'Northern Cyprus', XO: 'South Ossetia',
};
const codes = new Map();
for (const code of countries) {
  if (code.length !== 2) continue;
  const name = special[code] || regions.of(code);
  if (name) codes.set(name.toUpperCase(), code);
}

// Existing journal subtitles may contain a code, a country name or a complete place.
export function placeLabel(value) {
  const raw = value?.trim();
  if (!raw || /^global$/i.test(raw)) return { name: 'Worldwide' };
  const split = Math.max(raw.lastIndexOf(','), raw.lastIndexOf('·')) + 1;
  const suffix = raw.slice(split).trim();
  const key = suffix.toUpperCase();
  const code = aliases[key] || codes.get(key) || key;
  if (!/^[A-Z]{2}$/.test(code)) return { name: raw };
  const name = key === 'UNITED STATES OF AMERICA' ? suffix : special[code] || regions.of(code);
  if (!name) return { name: raw };
  return { code, name, prefix: raw.slice(0, split).trimEnd() };
}

export function countryName(value) {
  const { prefix, name } = placeLabel(value);
  return prefix ? `${prefix} ${name}` : name;
}

export function artistLocation(artist) {
  const area = artist?.area?.trim() || '';
  const country = artist?.country?.trim();
  if (!country || /^(global|XW|XU|ZZ)$/i.test(country)) return area || artist?.beginArea || '';
  const name = countryName(country);
  const last = area.split(',').pop().trim();
  const matches = last && (last.toUpperCase() === country.toUpperCase() ||
    last.toLowerCase() === name.toLowerCase() || aliases[last.toUpperCase()] === country);
  if (matches) return area.slice(0, area.length - last.length) + (last.length > 3 ? last : name);
  return area ? `${area}, ${name}` : name;
}

// Keep origin and associated area distinct in compact cards and saved journal subtitles.
export function artistSummary(artist) {
  const location = artistLocation(artist);
  const origin = artist?.beginArea?.trim();
  if (!origin || origin === location || location.startsWith(origin + ',') || location.endsWith(', ' + origin)) return location;
  return `${origin} · ${location}`;
}

// MusicBrainz's associated area is not necessarily where the artist was born or formed.
export function artistPlaces(data) {
  const area = data.area;
  return {
    country: data.country || area?.['iso-3166-1-codes']?.[0] || null,
    area: area?.name || null,
    beginArea: (data['begin-area'] || data.begin_area)?.name || null,
    endArea: (data['end-area'] || data.end_area)?.name || null,
  };
}

export function entitySubtitle(entity) {
  if (entity?.type !== 'artist') return entity?.artist_credit || '';
  return entity.location || entity.data?.location || (entity.artist_credit !== entity.title && entity.artist_credit) || '';
}
