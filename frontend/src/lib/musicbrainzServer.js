import { artistPlaces } from "@/lib/places";
import { recordingCredits } from './songDetails';
// src/lib/musicbrainzServer.js
import axios from 'axios';

const USER_AGENT = 'GrooveEstrella/2.0 ( https://github.com/farhanalireza/grooveestrella )';
const MUSICBRAINZ_BASE = 'https://musicbrainz.org/ws/2';
const CACHE_TTL_MS = 1000 * 60 * 60 * 24; // 24 hours in-memory cache

// In-memory cache
const memoryCache = new Map();
// In-flight promise tracker to deduplicate identical concurrent requests (e.g. generateMetadata + Page)
const inFlightPromises = new Map();

function getCached(key) {
  const item = memoryCache.get(key);
  if (!item) return null;
  if (Date.now() - item.timestamp > CACHE_TTL_MS) {
    memoryCache.delete(key);
    return null;
  }
  return item.data;
}

function setCached(key, data) {
  // Cap cache size at 3000 items to conserve memory while maximizing cache hits
  if (memoryCache.size > 3000) {
    const oldestKey = memoryCache.keys().next().value;
    memoryCache.delete(oldestKey);
  }
  memoryCache.set(key, { timestamp: Date.now(), data });
}

export function getCachedOrInFlight(key, fetcher) {
  const cached = getCached(key);
  if (cached) return Promise.resolve(cached);

  if (inFlightPromises.has(key)) {
    return inFlightPromises.get(key);
  }

  const promise = (async () => {
    try {
      const data = await fetcher();
      if (data) {
        setCached(key, data);
      }
      return data;
    } finally {
      inFlightPromises.delete(key);
    }
  })();

  inFlightPromises.set(key, promise);
  return promise;
}

// Chained sequential queue for MusicBrainz to adhere strictly to ~1 req/s on cold fetches
let requestQueue = Promise.resolve();
let lastRequestTime = 0;
const MIN_INTERVAL_MS = 1080;

function buildUrlWithParams(url, params = {}) {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...params, fmt: 'json' })) {
    if (v !== undefined && v !== null) sp.set(k, String(v));
  }
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}${sp.toString()}`;
}

function rateLimitedGet(url, params = {}) {
  const fullUrl = buildUrlWithParams(url, params);
  const rawCacheKey = `mb_http_${fullUrl}`;
  const memHit = getCached(rawCacheKey);
  if (memHit) {
    return Promise.resolve({ data: memHit, status: 200 });
  }

  const executeWithRetry = async (attempt = 1) => {
    const now = Date.now();
    const timeSinceLast = now - lastRequestTime;
    if (timeSinceLast < MIN_INTERVAL_MS) {
      await new Promise((resolve) => setTimeout(resolve, MIN_INTERVAL_MS - timeSinceLast));
    }
    lastRequestTime = Date.now();

    try {
      const res = await fetch(fullUrl, {
        headers: {
          'User-Agent': USER_AGENT,
          Accept: 'application/json',
        },
        next: { revalidate: 86400 },
        signal: AbortSignal.timeout(4500),
      });

      if (!res.ok) {
        if ((res.status === 503 || res.status === 429) && attempt < 3) {
          const backoff = 1100;
          console.warn(`MusicBrainz ${res.status} on ${url}, retry in ${backoff}ms (attempt ${attempt}/2)...`);
          await new Promise((resolve) => setTimeout(resolve, backoff));
          return executeWithRetry(attempt + 1);
        }
        const err = new Error(`MusicBrainz HTTP ${res.status}`);
        err.response = { status: res.status };
        throw err;
      }

      const data = await res.json();
      setCached(rawCacheKey, data);
      return { data, status: res.status };
    } catch (err) {
      const status = err.response?.status;
      if ((status === 503 || status === 429 || !err.response) && attempt < 3 && err.name !== 'TimeoutError') {
        const backoff = 1100;
        console.warn(`MusicBrainz ${status || err.code || 'error'} on ${url}, retry in ${backoff}ms (attempt ${attempt}/2)...`);
        await new Promise((resolve) => setTimeout(resolve, backoff));
        return executeWithRetry(attempt + 1);
      }
      throw err;
    }
  };

  const nextPromise = requestQueue.then(() => executeWithRetry(1), () => executeWithRetry(1));
  requestQueue = nextPromise;
  return nextPromise;
}

/**
 * Creates an elegant SVG data URL placeholder for songs/artists without album covers
 */
export function getPlaceholderCover(title = 'Music', artist = 'GrooveEstrella') {
  const cleanTitle = (title || 'Track').slice(0, 24).replace(/[<>&"]/g, '');
  const cleanArtist = (artist || '').slice(0, 20).replace(/[<>&"]/g, '');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400">
    <defs>
      <linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#17020B"/>
        <stop offset="50%" stop-color="#300918"/>
        <stop offset="100%" stop-color="#120208"/>
      </linearGradient>
    </defs>
    <rect width="400" height="400" fill="url(#g)" rx="24"/>
    <circle cx="200" cy="170" r="64" fill="#E8A87C" fill-opacity="0.2" stroke="#E8A87C" stroke-width="2"/>
    <path d="M190 145v45a18 18 0 1 1-12-17v-36l36-8v28a18 18 0 1 1-12-17v-5" fill="#E8A87C"/>
    <text x="200" y="275" font-family="system-ui, -apple-system, sans-serif" font-size="18" font-weight="700" fill="#f8fafc" text-anchor="middle">${cleanTitle}</text>
    <text x="200" y="305" font-family="system-ui, -apple-system, sans-serif" font-size="13" font-weight="500" fill="#E8A87C" text-anchor="middle" fill-opacity="0.8">${cleanArtist}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

/**
 * Open Artwork Resolver for Tracks:
 * Queries Cover Art Archive -> Deezer API -> Fallback SVG (strictly NO iTunes)
 */
export async function resolveOpenTrackCover(title, artist = '', rgId = null, relId = null) {
  const cleanTitle = (title || '').trim();
  const cleanArtist = (artist || '').trim();
  const query = `${cleanTitle} ${cleanArtist}`.trim();
  const cacheKey = `img_track_${query.toLowerCase()}_${rgId || relId || ''}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  // 1. Cover Art Archive
  if (rgId) {
    const caa = `https://coverartarchive.org/release-group/${rgId}/front-500`;
    setCached(cacheKey, caa);
    return caa;
  }
  if (relId) {
    const caa = `https://coverartarchive.org/release/${relId}/front-500`;
    setCached(cacheKey, caa);
    return caa;
  }

  // 2. Try Deezer public API (cached 24h)
  try {
    const deezerUrl = `https://api.deezer.com/search?q=${encodeURIComponent(query || cleanTitle)}&limit=1`;
    const deezerRes = await fetch(deezerUrl, {
      next: { revalidate: 86400 },
      signal: AbortSignal.timeout(1400),
    });
    if (deezerRes.ok) {
      const deezerData = await deezerRes.json();
      const item = deezerData?.data?.[0];
      if (item?.album?.cover_xl || item?.album?.cover_big || item?.album?.cover_medium) {
        const deezerCover = item.album.cover_xl || item.album.cover_big || item.album.cover_medium;
        setCached(cacheKey, deezerCover);
        return deezerCover;
      }
    }
  } catch (_) {
    // continue
  }

  // 3. Fallback SVG
  const fallback = getPlaceholderCover(cleanTitle, cleanArtist);
  setCached(cacheKey, fallback);
  return fallback;
}

/**
 * Filters out numeric tags, year tags (e.g. #1973, 1973, 70s), and non-musical catalog metadata
 */
/**
 * Formats genre / tag name with proper capitalization, preserving acronyms like R&B, EDM, K-Pop, Lo-Fi
 */
export function formatGenreName(str) {
  if (!str) return '';
  const clean = String(str).replace(/^#+/, '').trim();
  if (/^r&b$/i.test(clean)) return 'R&B';
  if (/^edm$/i.test(clean)) return 'EDM';
  if (/^idm$/i.test(clean)) return 'IDM';
  if (/^k-?pop$/i.test(clean)) return 'K-Pop';
  if (/^j-?pop$/i.test(clean)) return 'J-Pop';
  if (/^lo-?fi$/i.test(clean)) return 'Lo-Fi';
  if (/^hip-?hop$/i.test(clean)) return 'Hip Hop';
  if (/^synth-?pop$/i.test(clean)) return 'Synthpop';
  return clean
    .split(/[\s-]+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');
}

/**
 * Sanitizes genre tags by strictly filtering out numbers/years and non-musical catalog clutter,
 * without dropping short genre names like Pop, Rap, Rock, Ska, Dub, R&B, EDM, Emo.
 */
export function sanitizeGenreTags(tags = []) {
  if (!Array.isArray(tags)) return [];
  const valid = [];
  const seen = new Set();

  for (const t of tags) {
    const raw = typeof t === 'string' ? t : (t?.name || '');
    if (!raw) continue;
    const clean = raw.trim();
    const lower = clean.toLowerCase();

    // Discard any tags that are purely numeric or year/decade patterns (e.g. 1973, 70s, 1980s, #1973)
    if (/^\d+$/.test(clean.replace(/#/g, ''))) continue;
    if (/^#?\d{2,4}s?$/i.test(clean)) continue;
    if (/^\d{1,2}\s*(st|nd|rd|th)?\s*(century|anniversary)/i.test(lower)) continue;

    // Discard non-musical catalog/status metadata
    const ignoredMetadata = new Set([
      'album', 'albums', 'ep', 'single', 'singles', 'lp', 'cd', 'vinyl', 'audio',
      'favorite', 'favourites', 'favorites', 'favourite', 'seen live',
      'owned', 'wishlist', 'my collection', 'all time favorite', 'classic', 'masterpiece'
    ]);
    if (ignoredMetadata.has(lower)) continue;

    // Preserves short genres (pop, rap, ska, r&b, dub, emo, rock)
    if (!seen.has(lower)) {
      seen.add(lower);
      valid.push(formatGenreName(clean));
    }
  }

  return valid;
}

/**
 * Divides incoming MusicBrainz genres and community tags into distinct categories:
 * - genres: Curated musical genres sorted by vote count (e.g. Progressive Rock, Rock, Psychedelic Rock)
 * - styles: Musical styles and subgenres from community tags (e.g. Album Rock, Space Rock, Atmospheric)
 * - themes: Concepts, moods, lore (e.g. Concept Album, Philosophy, Masterpiece)
 * - eras: Decade and year tags (e.g. 1970s, 70s, 1973)
 * - others: General community tags
 */
export function categorizeTags(rawTags = [], rawGenres = []) {
  // 1. Curated official genres from MusicBrainz genres
  const genreVoteMap = new Map();
  for (const g of rawGenres || []) {
    const name = typeof g === 'string' ? g : g?.name;
    if (!name) continue;
    const count = (typeof g === 'object' && g.count) || 1;
    genreVoteMap.set(name.toLowerCase(), (genreVoteMap.get(name.toLowerCase()) || 0) + count);
  }

  const sortedGenres = Array.from(genreVoteMap.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([name, count]) => ({
      name: formatGenreName(name),
      rawName: name,
      count: count,
      category: 'genre',
    }));

  const primaryGenreNames = new Set(sortedGenres.map((g) => g.rawName.toLowerCase()));

  // 2. Folksonomy community tags
  const styles = [];
  const themes = [];
  const eras = [];
  const others = [];
  const seenTags = new Set();

  const ignoredMetadata = new Set([
    'album', 'albums', 'ep', 'single', 'singles', 'lp', 'cd', 'vinyl', 'audio',
    'owned', 'wishlist', 'my collection', 'all time favorite', 'seen live', 'favourite', 'favorites'
  ]);

  for (const t of rawTags || []) {
    const raw = typeof t === 'string' ? t : t?.name;
    if (!raw) continue;
    const clean = raw.trim();
    const lower = clean.toLowerCase();
    const count = (typeof t === 'object' && t.count) || 1;

    if (seenTags.has(lower)) continue;
    seenTags.add(lower);

    if (ignoredMetadata.has(lower)) continue;
    if (primaryGenreNames.has(lower)) continue; // already in primary genres

    // Era / decade / year detection
    if (/^#?\d{2,4}s?$/i.test(clean) || /^\d{4}$/.test(clean)) {
      eras.push({ name: clean.replace(/^#/, ''), count, category: 'era' });
      continue;
    }

    // Themes / Moods / Lore detection
    const isTheme = /concept|masterpiece|soundtrack|audiophile|acoustic|live|instrumental|vocal|guitar|bass|solo|melanchol|dark|psychedelic|trippy|philosoph|space|lyric/i.test(lower);
    if (isTheme) {
      themes.push({ name: formatGenreName(clean), count, category: 'theme' });
      continue;
    }

    // Styles / subgenres (musical stylistic terms)
    const isStyle = /rock|pop|jazz|metal|folk|blues|wave|punk|electronic|ambient|reggae|disco|funk|soul|indie|alternative|prog|hop|rap|dance|r&b|techno|house|trance|country/i.test(lower);
    if (isStyle) {
      styles.push({ name: formatGenreName(clean), count, category: 'style' });
    } else {
      others.push({ name: formatGenreName(clean), count, category: 'other' });
    }
  }

  // Sort each category by vote count descending
  styles.sort((a, b) => b.count - a.count);
  themes.sort((a, b) => b.count - a.count);
  eras.sort((a, b) => b.count - a.count);
  others.sort((a, b) => b.count - a.count);

  const allWithCounts = [
    ...sortedGenres,
    ...styles,
    ...themes,
    ...eras,
    ...others,
  ];

  const allFlatNames = allWithCounts.map((t) => t.name);

  return {
    genres: sortedGenres,
    styles,
    themes,
    eras,
    others,
    allWithCounts,
    allFlatNames,
    totalCount: allWithCounts.length,
  };
}

/**
 * Open Artwork Resolver for Artists:
 * Queries Deezer artist photography -> Wikipedia summary photo -> Fallback SVG (strictly NO iTunes)
 */
export async function resolveOpenArtistPhoto(artistName, mbid = null) {
  const name = (artistName || '').trim();
  if (!name) return getPlaceholderCover('Artist', 'GrooveEstrella');
  const cacheKey = `img_artist_${name.toLowerCase()}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  // 1. Try Deezer artist search (authentic artist photography, cached 24h)
  try {
    const deezerUrl = `https://api.deezer.com/search/artist?q=${encodeURIComponent(name)}&limit=1`;
    const deezerRes = await fetch(deezerUrl, {
      next: { revalidate: 86400 },
      signal: AbortSignal.timeout(1400),
    });
    if (deezerRes.ok) {
      const deezerData = await deezerRes.json();
      const item = deezerData?.data?.[0];
      if (item && (item.picture_xl || item.picture_big || item.picture_medium)) {
        const photo = item.picture_xl || item.picture_big || item.picture_medium;
        setCached(cacheKey, photo);
        return photo;
      }
    }
  } catch (_) {
    // continue
  }

  // 2. Wikipedia summary candidate search in parallel
  const candidates = [name, `${name} (band)`, `${name} (musician)`];
  try {
    const wikiPhotos = await Promise.allSettled(
      candidates.map((cand) =>
        axios.get(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(cand)}`, {
          headers: { 'User-Agent': USER_AGENT },
          timeout: 1800,
        }).then((res) => {
          const data = res.data;
          if (data && data.type !== 'disambiguation') {
            const photo = data.originalimage?.source || data.thumbnail?.source;
            if (photo && !photo.includes('Disambig') && !photo.includes('question_mark')) {
              return photo;
            }
          }
          return null;
        })
      )
    );
    for (const p of wikiPhotos) {
      if (p.status === 'fulfilled' && p.value) {
        setCached(cacheKey, p.value);
        return p.value;
      }
    }
  } catch (_) {}

  // 3. Fallback SVG
  const fallback = getPlaceholderCover(name, 'Artist');
  setCached(cacheKey, fallback);
  return fallback;
}

/**
 * Open Artwork Resolver for Albums:
 * Queries Cover Art Archive -> Deezer album search -> Fallback SVG (strictly NO iTunes)
 */
export async function resolveOpenAlbumCover(albumTitle, artistName = '', rgId = null, releaseId = null) {
  const query = `${albumTitle} ${artistName}`.trim();
  const cacheKey = `img_album_${query.toLowerCase()}_${releaseId || rgId || ''}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  // 1. If specific release/edition is requested, Cover Art Archive for that release takes precedence
  if (releaseId) {
    const caaRelease = `https://coverartarchive.org/release/${releaseId}/front-500`;
    setCached(cacheKey, caaRelease);
    return caaRelease;
  }

  // 1. Cover Art Archive
  if (rgId) {
    const caa = `https://coverartarchive.org/release-group/${rgId}/front-500`;
    setCached(cacheKey, caa);
    return caa;
  }

  // 2. Try Deezer album search
  try {
    const deezerRes = await axios.get('https://api.deezer.com/search/album', {
      params: { q: query || albumTitle, limit: 1 },
      timeout: 3000,
    });
    const item = deezerRes.data?.data?.[0];
    if (item && (item.cover_xl || item.cover_big || item.cover_medium)) {
      const cover = item.cover_xl || item.cover_big || item.cover_medium;
      setCached(cacheKey, cover);
      return cover;
    }
  } catch (_) {
    // continue
  }

  const fallback = getPlaceholderCover(albumTitle, artistName || 'Album');
  setCached(cacheKey, fallback);
  return fallback;
}

/**
 * Legacy Cover Art Archive URL resolver (kept for backward compatibility)
 */
export function getCoverArtUrl(releaseGroupId, releaseId, title = '', artist = '') {
  if (releaseGroupId) {
    return `https://coverartarchive.org/release-group/${releaseGroupId}/front-500`;
  }
  if (releaseId) {
    return `https://coverartarchive.org/release/${releaseId}/front-500`;
  }
  return getPlaceholderCover(title, artist);
}

/**
 * Searches MusicBrainz recordings and returns formatted tracks with rich metadata and real artwork
 */
export async function searchMusicBrainzTracksServer(query, limit = 10) {
  if (!query || !query.trim()) return [];
  const cacheKey = `search_track_${query.trim()}_${limit}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  try {
    const cleanQuery = query.trim();
    const response = await rateLimitedGet(`${MUSICBRAINZ_BASE}/recording/`, {
      query: cleanQuery,
      limit: Math.max(limit, 5),
    });

    const recordings = response.data?.recordings || [];
    if (!recordings.length) return [];

    // Filter and map to unified track model with async artwork resolution
    const results = await Promise.all(
      recordings.slice(0, limit).map(async (rec) => {
        const artistCredit = rec['artist-credit']?.map((a) => a.name).join('') || 'Unknown Artist';
        const artistsList = rec['artist-credit']?.map((a) => ({
          name: a.name,
          id: a.artist?.id || a.id || '',
        })) || [{ name: artistCredit, id: '' }];

        const primaryRelease = rec.releases?.[0];
        const rgId = primaryRelease?.['release-group']?.id;
        const relId = primaryRelease?.id;
        const albumTitle = primaryRelease?.title || rec.title;
        const tags = rec.tags?.map((t) => t.name) || [];

        // Resolve real, high-resolution artwork
        const coverUrl = await resolveOpenTrackCover(rec.title, artistCredit, rgId, relId);

        let releaseDate = primaryRelease?.date || rec['first-release-date'] || null;
        let releaseYear = null;
        if (releaseDate) {
          const parsed = new Date(releaseDate).getFullYear();
          if (!isNaN(parsed)) releaseYear = parsed;
        }

        const queryForLinks = `${rec.title} ${artistCredit}`;

        return {
          id: rec.id,
          trackId: rec.id,
          title: rec.title,
          name: rec.title,
          artist: artistsList,
          artists: artistsList,
          album: albumTitle,
          albumID: rgId || relId || rec.id,
          coverArt: coverUrl,
          url: coverUrl,
          releaseDate: releaseDate,
          releaseYear: releaseYear,
          durationMs: rec.length || 0,
          genres: tags.slice(0, 5),
          popularity: rec.score ? Math.min(100, Math.max(60, rec.score)) : 80,
          explicit: false,
          spoURL: `https://open.spotify.com/search/${encodeURIComponent(queryForLinks)}`,
          YTURL: `https://www.youtube.com/results?search_query=${encodeURIComponent(queryForLinks)}`,
          trackURI: `musicbrainz:track:${rec.id}`,
          mbid: rec.id,
          type: 'track',
        };
      })
    );

    setCached(cacheKey, results);
    return results;
  } catch (error) {
    console.error(`MusicBrainz search tracks failed for "${query}":`, error.message);
    return [];
  }
}

/**
 * Searches a single canonical track on MusicBrainz (used for link conversion & resolvers)
 */
export async function searchMusicBrainzTrackServer(query) {
  if (!query || !query.trim()) return null;
  const results = await searchMusicBrainzTracksServer(query, 5);
  if (!results.length) return null;

  // Find best match if query contains artist name
  const queryWords = query.toLowerCase().split(/\s+/);
  const bestMatch = results.find((r) => {
    const artistName = (Array.isArray(r.artist) ? r.artist.map((a) => a.name).join(' ') : String(r.artist)).toLowerCase();
    return queryWords.some((w) => w.length > 2 && artistName.includes(w));
  }) || results[0];

  return bestMatch;
}

/**
 * Searches MusicBrainz artists and returns formatted artist cards with real artist photography
 */
export async function searchMusicBrainzArtistsServer(query, limit = 10) {
  if (!query || !query.trim()) return [];
  const cacheKey = `search_artist_${query.trim()}_${limit}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  try {
    const response = await rateLimitedGet(`${MUSICBRAINZ_BASE}/artist/`, {
      query: query.trim(),
      limit: limit,
    });

    const artists = response.data?.artists || [];
    const results = await Promise.all(
      artists.map(async (art) => {
        const tags = art.tags?.map((t) => t.name) || [];
        const score = art.score || 80;
        const queryForLinks = art.name;

        // Resolve real artist photography
        const photoUrl = await resolveOpenArtistPhoto(art.name, art.id);

        return {
          id: art.id,
          title: art.name,
          name: art.name,
          artist: art.name,
          ...artistPlaces(art),
          type: 'artist',
          genres: tags.slice(0, 5),
          url: photoUrl,
          image: photoUrl,
          coverArt: photoUrl,
          followers: score ? score * 12500 : 85000,
          popularity: score,
          spoURL: `https://open.spotify.com/search/${encodeURIComponent(queryForLinks + ' artist')}`,
          YTURL: `https://www.youtube.com/results?search_query=${encodeURIComponent(queryForLinks + ' official')}`,
          trackURI: `musicbrainz:artist:${art.id}`,
          mbid: art.id,
        };
      })
    );

    setCached(cacheKey, results);
    return results;
  } catch (error) {
    console.error(`MusicBrainz search artists failed for "${query}":`, error.message);
    return [];
  }
}

/**
 * Searches MusicBrainz release-groups (albums/singles) and returns formatted albums with real album covers
 */
export async function searchMusicBrainzAlbumsServer(query, limit = 10) {
  if (!query || !query.trim()) return [];
  const cacheKey = `search_album_${query.trim()}_${limit}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  try {
    const response = await rateLimitedGet(`${MUSICBRAINZ_BASE}/release-group/`, {
      query: query.trim(),
      limit: limit,
    });

    const releaseGroups = response.data?.['release-groups'] || [];
    const results = await Promise.all(
      releaseGroups.map(async (rg) => {
        const artistCredit = rg['artist-credit']?.map((a) => a.name).join('') || 'Various Artists';
        const artistsList = rg['artist-credit']?.map((a) => ({
          name: a.name,
          id: a.artist?.id || '',
        })) || [{ name: artistCredit, id: '' }];

        // Resolve real album cover
        const coverUrl = await resolveOpenAlbumCover(rg.title, artistCredit, rg.id);

        let releaseDate = rg['first-release-date'] || null;
        let releaseYear = null;
        if (releaseDate) {
          const parsed = new Date(releaseDate).getFullYear();
          if (!isNaN(parsed)) releaseYear = parsed;
        }

        return {
          id: rg.id,
          title: rg.title,
          name: rg.title,
          artist: artistsList,
          artists: artistsList,
          url: coverUrl,
          image: coverUrl,
          coverArt: coverUrl,
          type: 'album',
          primaryType: rg['primary-type'] || 'Album',
          releaseDate: releaseDate,
          releaseYear: releaseYear,
          trackURI: `musicbrainz:album:${rg.id}`,
          spoURL: `https://open.spotify.com/search/${encodeURIComponent(rg.title + ' ' + artistCredit + ' album')}`,
          mbid: rg.id,
        };
      })
    );

    setCached(cacheKey, results);
    return results;
  } catch (error) {
    console.error(`MusicBrainz search albums failed for "${query}":`, error.message);
    return [];
  }
}

/**
 * Normalizes and categorizes external relations into rich platform links
 */
export function parseExternalLinks(relations = [], { title = '', artist = '', type = 'track', mbid = '' } = {}) {
  const links = [];
  const seenUrls = new Set();

  const addLink = (platform, label, url, category = 'streaming', handle = null) => {
    if (!url || seenUrls.has(url)) return;
    seenUrls.add(url);
    links.push({ platform, label, url, category, handle });
  };

  // Map MusicBrainz URL relations - includes EVERYTHING from open catalog
  for (const rel of relations || []) {
    const url = rel.url?.resource;
    const relType = (rel.type || '').toLowerCase();
    if (!url) continue;

    let platform = 'web';
    let label = rel.type || 'Web Link';
    let category = 'other';
    let handle = null;

    if (url.includes('instagram.com')) {
      platform = 'instagram'; label = 'Instagram'; category = 'social';
      handle = '@' + (url.split('instagram.com/')[1]?.split('/')[0]?.replace('@', '') || '');
    } else if (url.includes('twitter.com') || url.includes('x.com')) {
      platform = 'twitter'; label = 'X (Twitter)'; category = 'social';
      const rawUser = url.split('twitter.com/')[1] || url.split('x.com/')[1];
      handle = '@' + (rawUser?.split('/')[0]?.replace('@', '') || '');
    } else if (url.includes('threads.net')) {
      platform = 'threads'; label = 'Threads'; category = 'social';
      handle = '@' + (url.split('threads.net/')[1]?.split('/')[0]?.replace('@', '') || '');
    } else if (url.includes('facebook.com')) {
      platform = 'facebook'; label = 'Facebook'; category = 'social';
      handle = url.split('facebook.com/')[1]?.split('/')[0] || null;
    } else if (url.includes('tiktok.com')) {
      platform = 'tiktok'; label = 'TikTok'; category = 'social';
      handle = url.split('tiktok.com/')[1]?.split('/')[0] || null;
    } else if (url.includes('music.youtube.com')) {
      platform = 'youtubemusic'; label = 'YouTube Music'; category = 'streaming';
    } else if (url.includes('youtube.com') || url.includes('youtu.be')) {
      platform = 'youtube'; label = 'YouTube'; category = 'streaming';
    } else if (url.includes('spotify.com')) {
      platform = 'spotify'; label = 'Spotify'; category = 'streaming';
    } else if (url.includes('apple.com')) {
      platform = 'applemusic'; label = 'Apple Music'; category = 'streaming';
      const m = url.match(/apple\.com\/([a-z]{2})\//i);
      if (m) label = `Apple Music (${m[1].toUpperCase()})`;
    } else if (url.includes('deezer.com')) {
      platform = 'deezer'; label = 'Deezer'; category = 'streaming';
    } else if (url.includes('tidal.com')) {
      platform = 'tidal'; label = 'TIDAL'; category = 'streaming';
    } else if (url.includes('bandcamp.com')) {
      platform = 'bandcamp'; label = 'Bandcamp'; category = 'purchase';
    } else if (url.includes('soundcloud.com')) {
      platform = 'soundcloud'; label = 'SoundCloud'; category = 'streaming';
    } else if (url.includes('amazon.')) {
      platform = 'amazon'; label = 'Amazon Music'; category = 'streaming';
      const am = url.match(/amazon\.([a-z.]+)\//i);
      if (am && am[1] !== 'com') label = `Amazon Music (${am[1].toUpperCase()})`;
    } else if (url.includes('discogs.com')) {
      platform = 'discogs'; label = 'Discogs'; category = 'database';
    } else if (url.includes('allmusic.com')) {
      platform = 'allmusic'; label = 'AllMusic'; category = 'review';
    } else if (url.includes('rateyourmusic.com')) {
      platform = 'rateyourmusic'; label = 'RateYourMusic'; category = 'review';
    } else if (url.includes('genius.com') || relType.includes('lyrics')) {
      platform = 'genius'; label = 'Genius'; category = 'lyrics';
    } else if (url.includes('musixmatch.com')) {
      platform = 'musixmatch'; label = 'Musixmatch'; category = 'lyrics';
    } else if (url.includes('bandsintown.com')) {
      platform = 'bandsintown'; label = 'Bandsintown'; category = 'live';
    } else if (url.includes('songkick.com')) {
      platform = 'songkick'; label = 'Songkick'; category = 'live';
    } else if (url.includes('setlist.fm')) {
      platform = 'setlistfm'; label = 'Setlist.fm'; category = 'live';
    } else if (url.includes('livefans.jp')) {
      platform = 'livefans'; label = 'LiveFans'; category = 'live';
    } else if (url.includes('7digital.com')) {
      platform = '7digital'; label = '7digital'; category = 'purchase';
    } else if (url.includes('45cat.com')) {
      platform = '45cat'; label = '45cat'; category = 'database';
    } else if (url.includes('cdjapan.co.jp')) {
      platform = 'cdjapan'; label = 'CDJapan'; category = 'purchase';
    } else if (url.includes('bugs.co.kr')) {
      platform = 'bugs'; label = 'Bugs!'; category = 'streaming';
    } else if (url.includes('melon.com')) {
      platform = 'melon'; label = 'Melon'; category = 'streaming';
    } else if (url.includes('mora.jp')) {
      platform = 'mora'; label = 'mora'; category = 'purchase';
    } else if (url.includes('id.loc.gov')) {
      platform = 'loc'; label = 'Library of Congress'; category = 'database';
    } else if (url.includes('bnf.fr')) {
      platform = 'bnf'; label = 'BnF Catalogue'; category = 'database';
    } else if (url.includes('d-nb.info')) {
      platform = 'dnb'; label = 'DNB'; category = 'database';
    } else if (url.includes('imdb.com')) {
      platform = 'imdb'; label = 'IMDb'; category = 'database';
    } else if (url.includes('imvdb.com')) {
      platform = 'imvdb'; label = 'IMVDb'; category = 'database';
    } else if (url.includes('musicmoz.org')) {
      platform = 'musicmoz'; label = 'MusicMoz'; category = 'database';
    } else if (url.includes('musik-sammler.de')) {
      platform = 'musiksammler'; label = 'Musik-Sammler'; category = 'database';
    } else if (url.includes('muziekweb.nl')) {
      platform = 'muziekweb'; label = 'Muziekweb'; category = 'database';
    } else if (url.includes('secondhandsongs.com')) {
      platform = 'secondhandsongs'; label = 'SecondHandSongs'; category = 'database';
    } else if (url.includes('whosampled.com')) {
      platform = 'whosampled'; label = 'WhoSampled'; category = 'database';
    } else if (url.includes('wikipedia.org')) {
      platform = 'wikipedia'; label = 'Wikipedia'; category = 'encyclopedia';
    } else if (url.includes('wikidata.org')) {
      platform = 'wikidata'; label = 'Wikidata'; category = 'database';
    } else if (url.includes('last.fm')) {
      platform = 'lastfm'; label = 'Last.fm'; category = 'social';
    } else if (url.includes('bbc.co.uk') || relType.includes('review')) {
      platform = 'bbc'; label = 'BBC Music'; category = 'review';
    } else if (relType.includes('official') || relType === 'homepage') {
      platform = 'official'; label = 'Official Homepage'; category = 'official';
    } else {
      // Gracefully preserve all other external links from MusicBrainz
      try {
        const u = new URL(url);
        label = rel.type ? rel.type.split(/[\s-]+/).map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ') : u.hostname.replace(/^www\./, '');
        category = relType.includes('purchase') || relType.includes('order') ? 'purchase' : relType.includes('stream') ? 'streaming' : relType.includes('social') ? 'social' : 'other';
      } catch (_) {}
    }

    addLink(platform, label, url, category, handle);
  }

  // Ensure major platforms are present via smart search if not in relations
  const query = `${title || ''} ${artist || ''}`.trim();
  if (!links.some(l => l.platform === 'spotify') && query) {
    addLink('spotify', 'Spotify', `https://open.spotify.com/search/${encodeURIComponent(query)}`, 'streaming');
  }
  if (!links.some(l => l.platform === 'youtube') && query) {
    addLink('youtube', 'YouTube', `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`, 'streaming');
  }
  if (!links.some(l => l.platform === 'applemusic') && query) {
    addLink('applemusic', 'Apple Music', `https://music.apple.com/search?term=${encodeURIComponent(query)}`, 'streaming');
  }
  if (mbid && type) {
    addLink('musicbrainz', 'MusicBrainz', `https://musicbrainz.org/${type}/${mbid}`, 'database');
  }

  return links;
}

/**
 * Resolves informative overview / biography from Wikidata, Wikipedia, or MusicBrainz annotation
 */
export async function resolveDescription(name, title, artist, wikidataId, annotation, tags = [], entityType = 'release') {
  const targetName = (title || name || '').trim();
  const targetArtist = (artist || '').trim();
  const cacheKey = `desc_${entityType}_${wikidataId || ''}_${targetName.toLowerCase()}_${targetArtist.toLowerCase()}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  const primaryName = targetName || 'This release';
  const primaryArtist = targetArtist ? ` by ${targetArtist}` : '';
  const fallback = entityType !== 'release' ? null : (tags && tags.length > 0)
    ? `An acclaimed release by ${targetArtist || primaryName}, featuring recognized styles in ${tags.slice(0, 4).join(', ')}.`
    : `${primaryName} is a celebrated musical work${primaryArtist}. Explore its full catalog, tracklist, multiple pressings, community ratings, and universal streaming links on GrooveEstrella.`;

  // Fetch Wikipedia extract with a strict 1500ms timeout so it never stalls page load
  try {
    const fetchWikiExtract = async () => {
      // 1. Fast wbgetentities query using linked Wikidata ID
      if (wikidataId) {
        try {
          const wdRes = await axios.get('https://www.wikidata.org/w/api.php', {
            params: {
              action: 'wbgetentities',
              ids: wikidataId,
              props: 'sitelinks',
              sitefilter: 'enwiki',
              format: 'json',
            },
            headers: { 'User-Agent': USER_AGENT },
            timeout: 750,
          });
          const wikiTitle = wdRes.data?.entities?.[wikidataId]?.sitelinks?.enwiki?.title;
          if (wikiTitle) {
            const sumRes = await axios.get(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(wikiTitle)}`, {
              headers: { 'User-Agent': USER_AGENT },
              timeout: 750,
            });
            const ext = sumRes.data?.extract;
            if (ext && sumRes.data?.type !== 'disambiguation') {
              return ext;
            }
          }
        } catch (_) {}
      }

      // 2. Contextual Wikipedia Search (avoids ambiguous matches like "Red" -> color, "21" -> number)
      if (targetName) {
        try {
          const isProfile = entityType !== 'release';
          const searchQuery = isProfile ? `"${targetName}" ${entityType}` : `"${targetName}" ${targetArtist ? `"${targetArtist}"` : ''} album`.trim();
          const searchRes = await axios.get('https://en.wikipedia.org/w/api.php', {
            params: {
              action: 'query',
              list: 'search',
              srsearch: searchQuery,
              format: 'json',
            },
            headers: { 'User-Agent': USER_AGENT },
            timeout: 750,
          });

          const items = searchRes.data?.query?.search || [];
          if (items.length > 0) {
            const lowerTarget = targetName.toLowerCase();
            const lowerArtist = targetArtist.toLowerCase();

            // Match prioritizing exact title, (album), or artist containing title
            const exact = items.find((it) => it.title.toLowerCase() === lowerTarget);
            const withAlbum = items.find((it) => it.title.toLowerCase() === `${lowerTarget} (album)`);
            const withArtistAlbum = items.find(
              (it) => it.title.toLowerCase().includes(lowerTarget) && it.title.toLowerCase().includes(lowerArtist)
            );
            const containsAlbum = items.find(
              (it) => it.title.toLowerCase().includes(lowerTarget) && it.title.toLowerCase().includes('album')
            );
            const containsTitle = items.find((it) => it.title.toLowerCase().includes(lowerTarget));

            const best = isProfile
              ? items.find(it => it.title.toLowerCase() === `${lowerTarget} (${entityType})`) || exact
              : exact || withAlbum || withArtistAlbum || containsAlbum || containsTitle || items[0];

            if (best) {
              const sumRes = await axios.get(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(best.title)}`, {
                headers: { 'User-Agent': USER_AGENT },
                timeout: 750,
              });
              const ext = sumRes.data?.extract || '';
              // Verify it's music-related and not a disambiguation page
              const isMusicRelated = isProfile
                ? /band|singer|musician|composer|rapper|songwriter|producer|orchestra|choir|musical group|duo|vocalist|guitarist/i.test(ext.split('. ')[0])
                : /album|record|track|song|band|singer|musician|released|audio|studio|ep/i.test(ext);
              if (ext && sumRes.data?.type !== 'disambiguation' && isMusicRelated) {
                return ext;
              }
            }
          }
        } catch (_) {}
      }

      // 3. Meaningful MusicBrainz annotation (only if valid editorial lore, not technical matrix runouts)
      if (annotation && typeof annotation === 'string' && annotation.trim().length > 35) {
        const clean = annotation.trim();
        const isTechnical = /^(matrix|barcode|catalogue|cat#|cd matrix|runout|pressing plant|mastered by)/i.test(clean);
        if (!isTechnical) {
          // Clean basic wiki markup
          const stripped = clean.replace(/==.*?==/g, '').replace(/\[\[(?:[^|\]]*\|)?([^\]]+)\]\]/g, '$1').trim();
          if (stripped.length > 25) {
            return stripped;
          }
        }
      }

      return null;
    };

    const extract = await Promise.race([
      fetchWikiExtract(),
      new Promise((res) => setTimeout(() => res(null), 850)),
    ]);

    if (extract) {
      setCached(cacheKey, extract);
      return extract;
    }
  } catch (_) {}

  setCached(cacheKey, fallback);
  return fallback;
}

/**
 * Fetches recording (track) details by MBID with complete metadata and real artwork
 */
export async function fetchMusicBrainzTrackServer(id) {
  if (!id) return null;
  const isUUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
  if (!isUUID) return null;

  const cacheKey = `track_detail_${id}`;
  return getCachedOrInFlight(cacheKey, async () => {
    try {
      const response = await rateLimitedGet(`${MUSICBRAINZ_BASE}/recording/${id}`, {
        inc: 'artists+releases+release-groups+ratings+tags+genres+url-rels+artist-rels+work-rels+work-level-rels+annotation',
      });

      const rec = response.data;
      if (!rec || !rec.title) return null;

      const artistCredit = rec['artist-credit']?.map((a) => a.name).join('') || 'Unknown Artist';
      const artistsList = rec['artist-credit']?.map((a) => ({
        name: a.name,
        id: a.artist?.id || a.id || '',
      })) || [{ name: artistCredit, id: '' }];

      const primaryRelease = rec.releases?.[0];
      const rgId = primaryRelease?.['release-group']?.id;
      const relId = primaryRelease?.id;
      const albumTitle = primaryRelease?.title || rec.title;
      const tags = rec.tags?.map((t) => t.name) || [];
      const allTags = rec.tags?.map((t) => ({ name: t.name, count: t.count || 0 })) || [];
      const rawGenres = rec.genres || [];
      const categorizedTags = categorizeTags(rec.tags || [], rawGenres);
      const primaryGenre = categorizedTags.genres[0]?.name || categorizedTags.styles[0]?.name || sanitizeGenreTags(tags)[0] || null;

      // Resolve authentic, high-res artwork
      const coverUrl = await resolveOpenTrackCover(rec.title, artistCredit, rgId, relId);

      let releaseDate = primaryRelease?.date || rec['first-release-date'] || null;
      let releaseYear = null;
      if (releaseDate) {
        const parsed = new Date(releaseDate).getFullYear();
        if (!isNaN(parsed)) releaseYear = parsed;
      }

      const queryForLinks = `${rec.title} ${artistCredit}`;

      // Extract Wikidata ID if available
      const wikidataRel = rec.relations?.find((r) => r.type === 'wikidata' || r.url?.resource?.includes('wikidata.org'));
      const wikidataId = wikidataRel?.url?.resource?.split('/')?.filter(Boolean)?.pop() || null;

      // Resolve rich description / background
      const description = await resolveDescription(rec.title, rec.title, artistCredit, wikidataId, rec.annotation, tags);

      // Parse external links
      const externalLinks = parseExternalLinks(rec.relations, {
        title: rec.title,
        artist: artistCredit,
        type: 'recording',
        mbid: rec.id,
      });

      // Rating / Reviews info
      const rating = rec.rating
        ? {
            value: rec.rating.value !== undefined ? rec.rating.value : null,
            votesCount: rec.rating['votes-count'] || 0,
          }
        : null;

      const trackData = {
        credits: recordingCredits(rec),
        id: rec.id,
        trackId: rec.id,
        name: rec.title,
        title: rec.title,
        artists: artistsList,
        artist: artistsList,
        album: {
          id: rgId || relId || rec.id,
          name: albumTitle,
          title: albumTitle,
          images: [{ url: coverUrl, width: 600, height: 600 }],
          release_date: releaseDate || 'Unknown',
        },
        coverArt: coverUrl,
        url: coverUrl,
        releaseDate: releaseDate,
        releaseYear: releaseYear,
        duration_ms: rec.length || 0,
        durationMs: rec.length || 0,
        primaryGenre: primaryGenre,
        genres: categorizedTags.genres.length > 0 ? categorizedTags.genres.map((g) => g.name) : sanitizeGenreTags(tags).slice(0, 5),
        categorizedTags: categorizedTags,
        tags: tags,
        allTags: allTags,
        description: description,
        rating: rating,
        externalLinks: externalLinks,
        popularity: rec.score ? Math.min(100, Math.max(60, rec.score)) : 85,
        explicit: false,
        external_urls: {
          spotify: `https://open.spotify.com/search/${encodeURIComponent(queryForLinks)}`,
          musicbrainz: `https://musicbrainz.org/recording/${rec.id}`,
        },
        spoURL: `https://open.spotify.com/search/${encodeURIComponent(queryForLinks)}`,
        YTURL: `https://www.youtube.com/results?search_query=${encodeURIComponent(queryForLinks)}`,
        uri: `musicbrainz:track:${rec.id}`,
        trackURI: `musicbrainz:track:${rec.id}`,
        type: 'track',
        originalPlatform: 'musicbrainz',
        originalId: rec.id,
      };

      return trackData;
    } catch (error) {
      console.error(`Failed to fetch MusicBrainz track for ID "${id}":`, error.message);
      return null;
    }
  });
}

/**
 * Fetches artist details, top recordings, and discography by MBID with real artist photography
 */
export async function fetchMusicBrainzArtistServer(id) {
  if (!id) return null;
  const cacheKey = `artist_detail_${id}`;

  return getCachedOrInFlight(cacheKey, async () => {
    try {
      // 1. Fetch artist core info with both URL relations and Artist relations (lineups/members)
      const artistRes = await rateLimitedGet(`${MUSICBRAINZ_BASE}/artist/${id}`, {
        inc: 'tags+genres+ratings+url-rels+artist-rels+annotation',
      });

      const artistData = artistRes.data;
      if (!artistData || !artistData.name) return null;

      const tags = artistData.tags?.map((t) => t.name) || [];
      const allTags = artistData.tags?.map((t) => ({ name: t.name, count: t.count || 0 })) || [];
      const rawGenres = artistData.genres || [];
      const categorizedTags = categorizeTags(artistData.tags || [], rawGenres);
      const primaryGenre = categorizedTags.genres[0]?.name || categorizedTags.styles[0]?.name || sanitizeGenreTags(tags)[0] || null;
      const queryForLinks = artistData.name;

      // Extract Wikidata ID if available
      const wikidataRel = artistData.relations?.find((r) => r.type === 'wikidata' || r.url?.resource?.includes('wikidata.org'));
      const wikidataId = wikidataRel?.url?.resource?.split('/')?.filter(Boolean)?.pop() || null;

      // Rating / Reviews info
      const rating = artistData.rating
        ? {
            value: artistData.rating.value !== undefined ? artistData.rating.value : null,
            votesCount: artistData.rating['votes-count'] || 0,
          }
        : null;

      // Parse all external links comprehensively
      const externalLinks = parseExternalLinks(artistData.relations, {
        title: artistData.name,
        artist: artistData.name,
        type: 'artist',
        mbid: artistData.id,
      });

      // Distinguish Group vs Solo Artist & parse member relationships
      const artistType = artistData.type || 'Artist';
      const isGroup = /group|band|orchestra|choir/i.test(artistType);

      const bandMemberMap = new Map();
      const memberBandsMap = new Map();
      const supportingMap = new Map();
      const collabMap = new Map();

      const mergeMemberRelation = (targetMap, rel) => {
        const artistObj = rel.artist;
        if (!artistObj?.id) return;
        const attrs = Array.isArray(rel.attributes) ? rel.attributes : [];
        const isOg = attrs.some((a) => /original|founder/i.test(a));
        const period = {
          begin: rel.begin || null,
          end: rel.end || null,
          ended: !!rel.ended,
        };

        if (!targetMap.has(artistObj.id)) {
          targetMap.set(artistObj.id, {
            id: artistObj.id,
            name: artistObj.name,
            sortName: artistObj['sort-name'],
            disambiguation: artistObj.disambiguation || null,
            roles: [...attrs],
            isFounder: isOg,
            begin: period.begin,
            end: period.end,
            ended: period.ended,
            periods: period.begin || period.end || period.ended ? [period] : [],
          });
          return;
        }

        const existing = targetMap.get(artistObj.id);
        for (const a of attrs) {
          if (!existing.roles.includes(a)) existing.roles.push(a);
        }
        if (isOg) existing.isFounder = true;

        if (period.begin || period.end || period.ended) {
          const pKey = `${period.begin || ''}|${period.end || ''}|${period.ended}`;
          const hasP = existing.periods.some((p) => `${p.begin || ''}|${p.end || ''}|${p.ended}` === pKey);
          if (!hasP) existing.periods.push(period);
        }

        // Earliest begin
        if (period.begin && (!existing.begin || period.begin < existing.begin)) {
          existing.begin = period.begin;
        }
        // Any open tenure keeps member active/unended unless all tenures ended
        if (!period.ended && !period.end) {
          existing.ended = false;
          existing.end = null;
        } else if (existing.ended || existing.periods.length === 1) {
          const allEnded = existing.periods.length > 0 && existing.periods.every((p) => p.ended || !!p.end);
          if (allEnded) {
            existing.ended = true;
            const latestEnd = existing.periods
              .map((p) => p.end)
              .filter(Boolean)
              .sort()
              .pop();
            existing.end = latestEnd || existing.end;
          }
        }
      };

      for (const rel of artistData.relations || []) {
        if (rel['target-type'] === 'artist' && rel.artist) {
          if (rel.type === 'member of band') {
            if (rel.direction === 'forward') {
              mergeMemberRelation(memberBandsMap, rel);
            } else {
              mergeMemberRelation(bandMemberMap, rel);
            }
          } else if (rel.type?.includes('supporting')) {
            mergeMemberRelation(supportingMap, rel);
          } else if (rel.type === 'collaboration' || rel.type?.includes('involved') || rel.type?.includes('tribute')) {
            if (!collabMap.has(rel.artist.id)) {
              collabMap.set(rel.artist.id, {
                id: rel.artist.id,
                name: rel.artist.name,
                sortName: rel.artist['sort-name'],
                disambiguation: rel.artist.disambiguation || null,
                roles: rel.attributes || [],
                begin: rel.begin || null,
                end: rel.end || null,
                ended: !!rel.ended,
                relationType: rel.type,
              });
            }
          }
        }
      }

      const ogMembers = [];
      const currentMembers = [];
      const pastMembers = [];

      for (const m of bandMemberMap.values()) {
        if (m.periods.length > 1) {
          m.periods.sort((a, b) => (a.begin || '9999').localeCompare(b.begin || '9999'));
        }
        const isPast = m.ended || !!m.end;
        if (m.isFounder) ogMembers.push(m);
        if (!isPast) currentMembers.push(m);
        else pastMembers.push(m);
      }

      const supportingMusicians = Array.from(supportingMap.values());
      const memberBands = Array.from(memberBandsMap.values());
      const collaborations = Array.from(collabMap.values());

      // 2. Concurrently fetch release-groups, photo, description, and Deezer top tracks!
      const fetchDeezerTracks = async () => {
        try {
          const searchUrl = `https://api.deezer.com/search/artist?q=${encodeURIComponent(artistData.name.trim())}&limit=1`;
          const deezerArtistRes = await fetch(searchUrl, {
            next: { revalidate: 86400 },
            signal: AbortSignal.timeout(2000),
          });
          if (!deezerArtistRes.ok) return [];
          const deezerArtistData = await deezerArtistRes.json();
          const deezerArtist = deezerArtistData?.data?.[0];
          if (deezerArtist?.id) {
            const deezerTopRes = await fetch(`https://api.deezer.com/artist/${deezerArtist.id}/top?limit=10`, {
              next: { revalidate: 86400 },
              signal: AbortSignal.timeout(2000),
            });
            if (!deezerTopRes.ok) return [];
            const deezerTopData = await deezerTopRes.json();
            const deezerSongs = deezerTopData?.data || [];
            if (deezerSongs.length > 0) {
              return deezerSongs.map((s) => {
                const songCover = s.album?.cover_xl || s.album?.cover_big || s.album?.cover_medium;
                let songYear = null;
                if (s.album?.release_date) {
                  const parsed = new Date(s.album.release_date).getFullYear();
                  if (!isNaN(parsed)) songYear = parsed;
                }
                return {
                  id: `dz-${s.id}`,
                  trackId: `dz-${s.id}`,
                  title: s.title,
                  name: s.title,
                  url: songCover,
                  coverArt: songCover,
                  artists: [{ name: artistData.name, id: artistData.id }],
                  artist: [{ name: artistData.name, id: artistData.id }],
                  album: s.album?.title || '',
                  albumID: s.album?.id ? `dz-${s.album.id}` : '',
                  releaseDate: s.album?.release_date || null,
                  releaseYear: songYear,
                  durationMs: (s.duration || 0) * 1000,
                  duration_ms: (s.duration || 0) * 1000,
                  duration: (s.duration || 0) * 1000,
                  popularity: s.rank ? Math.min(100, Math.round(s.rank / 10000)) : 88,
                  explicit: !!s.explicit_lyrics,
                  spoURL: `https://open.spotify.com/search/${encodeURIComponent(s.title + ' ' + artistData.name)}`,
                  YTURL: `https://www.youtube.com/results?search_query=${encodeURIComponent(s.title + ' ' + artistData.name)}`,
                  trackURI: `deezer:track:${s.id}`,
                  type: 'track',
                };
              });
            }
          }
        } catch (_) {}
        return [];
      };

      const [releaseGroupsRes, coverUrl, description, deezerTopTracks] = await Promise.all([
        rateLimitedGet(`${MUSICBRAINZ_BASE}/release-group`, {
          artist: id,
          type: 'album|ep|single',
          limit: 100,
        }).catch((err) => {
          console.warn(`MusicBrainz release-group fetch warning for artist ${id}:`, err?.message);
          return { data: { 'release-groups': [] } };
        }),
        resolveOpenArtistPhoto(artistData.name, artistData.id),
        resolveDescription(artistData.name, artistData.name, artistData.name, wikidataId, artistData.annotation, tags, isGroup ? 'band' : 'musician'),
        fetchDeezerTracks(),
      ]);

      let topTracks = deezerTopTracks;

      // Only if Deezer top tracks unavailable, fallback to MusicBrainz recordings
      if (!topTracks || topTracks.length === 0) {
        try {
          const recordingsRes = await rateLimitedGet(`${MUSICBRAINZ_BASE}/recording`, {
            artist: id,
            limit: 10,
          });
          const rawRecs = recordingsRes.data?.recordings || [];
          topTracks = rawRecs.map((rec) => {
            const primaryRel = rec.releases?.[0];
            const rgId = primaryRel?.['release-group']?.id;
            const relId = primaryRel?.id;
            const trackCover = rgId
              ? `https://coverartarchive.org/release-group/${rgId}/front-500`
              : relId
              ? `https://coverartarchive.org/release/${relId}/front-500`
              : coverUrl;

            let releaseDate = primaryRel?.date || rec['first-release-date'] || null;
            let releaseYear = null;
            if (releaseDate) {
              const parsed = new Date(releaseDate).getFullYear();
              if (!isNaN(parsed)) releaseYear = parsed;
            }

            return {
              id: rec.id,
              trackId: rec.id,
              title: rec.title,
              name: rec.title,
              url: trackCover,
              coverArt: trackCover,
              artists: [{ name: artistData.name, id: artistData.id }],
              artist: [{ name: artistData.name, id: artistData.id }],
              album: primaryRel?.title || '',
              albumID: primaryRel?.id || '',
              releaseDate: releaseDate,
              releaseYear: releaseYear,
              durationMs: rec.length || 0,
              duration_ms: rec.length || 0,
              duration: rec.length || 0,
              popularity: 85,
              explicit: false,
              spoURL: `https://open.spotify.com/search/${encodeURIComponent(rec.title + ' ' + artistData.name)}`,
              YTURL: `https://www.youtube.com/results?search_query=${encodeURIComponent(rec.title + ' ' + artistData.name)}`,
              trackURI: `musicbrainz:track:${rec.id}`,
              type: 'track',
            };
          });
        } catch (_) {}
      }

      // Process all releases and categorize into studio albums vs other release types
      const rawRgs = releaseGroupsRes.data?.['release-groups'] || [];
      const seenTitles = new Set();
      const studioAlbums = [];
      const allReleases = [];

      for (const rg of rawRgs) {
        const cleanTitle = (rg.title || '').trim();
        const primaryType = rg['primary-type'] || 'Album';
        const secondaryTypes = rg['secondary-types'] || [];
        const normKey = `${cleanTitle.toLowerCase()}_${primaryType.toLowerCase()}`;

        if (!seenTitles.has(normKey)) {
          seenTitles.add(normKey);
          const releaseDate = rg['first-release-date'] || null;
          let releaseYear = null;
          if (releaseDate) {
            const parsed = new Date(releaseDate).getFullYear();
            if (!isNaN(parsed)) releaseYear = parsed;
          }

          const isCompilation = secondaryTypes.some((s) => (s || '').toLowerCase().includes('compilation'));
          const isLive = secondaryTypes.some((s) => (s || '').toLowerCase().includes('live'));
          const isRemix = secondaryTypes.some((s) => (s || '').toLowerCase().includes('remix'));

          let typeCategory = 'album';
          if (isCompilation) typeCategory = 'compilation';
          else if (isLive) typeCategory = 'live';
          else if (isRemix) typeCategory = 'remix';
          else if (primaryType.toLowerCase() === 'single') typeCategory = 'single';
          else if (primaryType.toLowerCase() === 'ep') typeCategory = 'ep';

          const albumCover = rg.id
            ? `https://coverartarchive.org/release-group/${rg.id}/front-500`
            : getPlaceholderCover(cleanTitle, artistData.name);

          const releaseObj = {
            id: rg.id,
            title: cleanTitle,
            name: cleanTitle,
            url: albumCover,
            image: albumCover,
            coverArt: albumCover,
            artist: [{ name: artistData.name, id: artistData.id }],
            artists: [{ name: artistData.name, id: artistData.id }],
            releaseDate: releaseDate,
            releaseYear: releaseYear,
            trackURI: `musicbrainz:album:${rg.id}`,
            primaryType: primaryType,
            secondaryTypes: secondaryTypes,
            typeCategory: typeCategory,
            type: 'album',
            explicit: false,
          };

          allReleases.push(releaseObj);

          // Strict Studio Albums: Primary type Album, no compilations, no live recordings, no remixes
          if (primaryType.toLowerCase() === 'album' && !isCompilation && !isLive && !isRemix) {
            studioAlbums.push(releaseObj);
          }
        }
      }

      // Sort studio albums strictly in REVERSE CHRONOLOGICAL ORDER (newest first)
      studioAlbums.sort((a, b) => {
        const ya = a.releaseYear || 0;
        const yb = b.releaseYear || 0;
        if (ya !== yb) return yb - ya;
        return (b.releaseDate || '').localeCompare(a.releaseDate || '');
      });

      // Sort all releases strictly in REVERSE CHRONOLOGICAL ORDER
      allReleases.sort((a, b) => {
        const ya = a.releaseYear || 0;
        const yb = b.releaseYear || 0;
        if (ya !== yb) return yb - ya;
        return (b.releaseDate || '').localeCompare(a.releaseDate || '');
      });

      const formatted = {
        id: artistData.id,
        name: artistData.name,
        title: artistData.name,
        ...artistPlaces(artistData),
        type: artistType,
        isGroup: isGroup,
        gender: artistData.gender || null,
        lifeSpan: artistData['life-span'] || null,
        disambiguation: artistData.disambiguation || null,
        members: {
          og: ogMembers,
          current: currentMembers,
          past: pastMembers,
          supporting: supportingMusicians,
          totalCount: currentMembers.length + pastMembers.length,
        },
        bands: memberBands,
        collaborations: collaborations,
        genres: categorizedTags.genres.length > 0 ? categorizedTags.genres.map((g) => g.name) : sanitizeGenreTags(tags).slice(0, 6),
        primaryGenre: primaryGenre,
        categorizedTags: categorizedTags,
        tags: tags,
        allTags: allTags,
        description: description,
        rating: rating,
        externalLinks: externalLinks,
        followers: { total: 450000 },
        popularity: 88,
        images: [{ url: coverUrl, width: 600, height: 600 }],
        coverArt: coverUrl,
        url: coverUrl,
        external_urls: {
          spotify: `https://open.spotify.com/search/${encodeURIComponent(queryForLinks + ' artist')}`,
          musicbrainz: `https://musicbrainz.org/artist/${artistData.id}`,
        },
        uri: `musicbrainz:artist:${artistData.id}`,
        trackURI: `musicbrainz:artist:${artistData.id}`,
        topTracks: topTracks || [],
        albums: studioAlbums,
        studioAlbums: studioAlbums,
        allReleases: allReleases,
        releaseGroupCount: releaseGroupsRes.data?.['release-group-count'] || rawRgs.length,
        releaseGroupOffset: rawRgs.length,
        discography: allReleases,
      };

      return formatted;
    } catch (error) {
      console.error(`Failed to fetch MusicBrainz artist for ID "${id}":`, error.message);
    }
  });
}

/**
 * Helper to get clean country code text (no emoji flags)
 */
export function getCountryCode(code) {
  if (!code || code === 'Global' || code === 'XW') return 'Worldwide';
  if (code === 'XE') return 'Europe';
  return code.toUpperCase();
}

/**
 * Backward-compatible helper returning clean country code
 */
export function getCountryFlag(code) {
  return getCountryCode(code);
}

/**
 * Clusters raw MusicBrainz releases into curated, distinct editions.
 * Combines identical regional pressings and multi-formats into a single hierarchical edition tree:
 * Parent Edition (contains Vinyl, CD, Cassette, Digital) -> Child Pressings (with country codes, dates, catalog numbers, and format specs).
 */
export function clusterEditions(releases = [], albumTitle = 'Album', firstReleaseDate = '', canonicalOriginalId = null) {
  if (!releases || releases.length === 0) return [];

  // Sort raw releases: Official first, earliest date first
  const sorted = [...releases].sort((a, b) => {
    if (a.status === 'Official' && b.status !== 'Official') return -1;
    if (b.status === 'Official' && a.status !== 'Official') return 1;
    if (firstReleaseDate) {
      if (a.date === firstReleaseDate && b.date !== firstReleaseDate) return -1;
      if (b.date === firstReleaseDate && a.date !== firstReleaseDate) return 1;
    }
    return (a.date || '9999').localeCompare(b.date || '9999');
  });

  const resolvedCanonicalId = canonicalOriginalId || sorted[0]?.id;
  const canonicalRelease = sorted.find((r) => r.id === resolvedCanonicalId) || sorted[0];
  const canonicalTrackCount = (canonicalRelease?.media || []).reduce((acc, m) => acc + (m['track-count'] || 0), 0) || 10;
  const canonicalYear = canonicalRelease?.date ? parseInt(canonicalRelease.date.slice(0, 4), 10) : (firstReleaseDate ? parseInt(firstReleaseDate.slice(0, 4), 10) : null);

  const editionMap = new Map();

  for (const r of sorted) {
    const date = r.date || '';
    const year = date ? parseInt(date.slice(0, 4), 10) : null;
    const media = r.media || [];
    const discCount = media.length || 1;
    const totalTracks = media.reduce((acc, m) => acc + (m['track-count'] || 0), 0) || canonicalTrackCount;
    const rawFormat = media.map((m) => m.format).filter(Boolean)[0] || 'CD';

    let formatFamily = 'CD';
    if (/vinyl|lp|12"/i.test(rawFormat)) formatFamily = 'Vinyl';
    else if (/sacd|hybrid/i.test(rawFormat)) formatFamily = 'SACD';
    else if (/cassette|tape/i.test(rawFormat)) formatFamily = 'Cassette';
    else if (/digital|file|stream/i.test(rawFormat)) formatFamily = 'Digital';

    const cleanTitle = (r.title || albumTitle).trim();
    const disambig = (r.disambiguation || '').trim();
    const combo = `${cleanTitle} ${disambig}`.toLowerCase();

    // Check specific edition characteristics
    const isCollector = /collector/i.test(combo);
    const annivMatch = combo.match(/(\d+)(?:th|st|nd|rd)?\s+anniversary/i);
    const isImmersion = combo.includes('immersion') || combo.includes('box set');
    const isDeluxe = !isCollector && !annivMatch && !isImmersion && (
      /deluxe|expanded|super deluxe|bonus track|bonus disc|special edition/i.test(combo) ||
      totalTracks > canonicalTrackCount + 2
    );
    const isRemaster = /remaster|mobile fidelity|mfsl|ultradisc|audiophile|half-speed/i.test(combo);
    const isSurround = /quad|surround|5\.1|atmos|spatial/i.test(combo);
    const isLive = combo.includes('live') && !combo.includes('experience');

    // Canonical original release check
    const isOriginal = (r.id === resolvedCanonicalId) || (
      !isCollector && !annivMatch && !isImmersion && !isDeluxe && !isRemaster && !isSurround && !isLive &&
      canonicalYear && year === canonicalYear && (!disambig || /standard|original/i.test(disambig))
    );

    let category = 'Standard';
    let editionKey = '';
    let editionName = '';

    if (isCollector) {
      category = 'Collector';
      editionKey = 'COLLECTOR_EDITION';
      editionName = "Collector's Edition";
    } else if (isOriginal) {
      category = 'Original';
      editionKey = 'ORIGINAL_RELEASE';
      editionName = `Original ${canonicalYear || year || ''} Release`.trim();
    } else if (annivMatch) {
      category = 'Anniversary';
      editionKey = `ANNIV_${annivMatch[1]}`;
      editionName = `${annivMatch[1]}th Anniversary Edition${totalTracks > canonicalTrackCount ? ' (Expanded)' : ''}`;
    } else if (isImmersion) {
      category = 'Deluxe';
      editionKey = 'BOX_SET_IMMERSION';
      editionName = 'Box Set / Immersion Edition';
    } else if (isDeluxe) {
      category = 'Deluxe';
      const bonusDiff = totalTracks > canonicalTrackCount ? totalTracks - canonicalTrackCount : 0;
      editionKey = `DELUXE_${totalTracks}_${bonusDiff}`;
      editionName = `${year ? `${year} ` : ''}Deluxe Edition (${totalTracks} Tracks)`;
    } else if (isSurround) {
      category = 'Surround';
      editionKey = combo.includes('atmos') ? 'ATMOS_SPATIAL' : 'SURROUND_MIX';
      editionName = combo.includes('atmos') ? 'Dolby Atmos / Spatial Audio Mix' : 'Surround Sound / Quadraphonic Mix';
    } else if (isRemaster) {
      category = 'Remaster';
      const era = year ? Math.floor(year / 5) * 5 : 'REM';
      editionKey = `REMASTER_${era}`;
      editionName = `${year ? `${year} ` : ''}Remastered Edition`;
    } else if (isLive) {
      category = 'Live';
      editionKey = 'LIVE_EDITION';
      editionName = 'Live / Concert Edition';
    } else {
      category = 'Standard';
      const decade = year ? `${Math.floor(year / 10) * 10}s` : 'Reissue';
      editionKey = `REISSUE_${decade}`;
      editionName = `${year ? `${year} ` : ''}Reissue`;
    }

    if (!editionMap.has(editionKey)) {
      editionMap.set(editionKey, {
        id: r.id,
        title: cleanTitle,
        editionName: editionName,
        category: category,
        isOriginal: category === 'Original',
        year: year || canonicalYear,
        date: date,
        format: rawFormat,
        formatFamily: formatFamily,
        formats: [formatFamily],
        discCount: discCount,
        totalTracks: totalTracks,
        bonusTracks: totalTracks > canonicalTrackCount ? totalTracks - canonicalTrackCount : 0,
        disambiguation: disambig,
        countries: [],
        labels: [],
        coverArt: `https://coverartarchive.org/release/${r.id}/front-500`,
        status: r.status || 'Official',
        hasOfficial: r.status === 'Official',
        pressingsCount: 0,
        pressings: [],
      });
    }

    const ed = editionMap.get(editionKey);
    ed.pressingsCount++;

    if (formatFamily && !ed.formats.includes(formatFamily)) {
      ed.formats.push(formatFamily);
    }
    const country = r.country || r['release-events']?.[0]?.area?.name;
    if (country && !ed.countries.includes(country)) {
      ed.countries.push(country);
    }

    const labelInfos = (r['label-info'] || []).map((l) => ({
      name: l.label?.name || '',
      catNo: l['catalog-number'] || '',
    })).filter((l) => l.name);

    labelInfos.forEach((l) => {
      if (!ed.labels.includes(l.name)) ed.labels.push(l.name);
    });

    // Add this regional release to the nested pressings tree (clean country codes, NO emoji flags)
    const code = getCountryCode(country);
    ed.pressings.push({
      id: r.id,
      title: cleanTitle,
      disambiguation: disambig || 'Standard Release',
      country: country || 'Global',
      countryCode: code,
      countryFlag: code,
      date: date || 'Unknown Date',
      year: year,
      format: rawFormat,
      formatFamily: formatFamily,
      barcode: r.barcode || null,
      catalogNumber: labelInfos[0]?.catNo || null,
      labels: labelInfos.map((l) => l.name),
      status: r.status || 'Official',
      trackCount: totalTracks,
      discCount: discCount,
      coverArt: `https://coverartarchive.org/release/${r.id}/front-500`,
    });

    // Track best release id and cover art
    if (r.status === 'Official' && !ed.hasOfficial) {
      ed.id = r.id;
      ed.hasOfficial = true;
      ed.coverArt = `https://coverartarchive.org/release/${r.id}/front-500`;
    }
    if (year && (!ed.year || year < ed.year)) {
      ed.year = year;
    }
    if (totalTracks > ed.totalTracks) {
      ed.totalTracks = totalTracks;
      ed.bonusTracks = totalTracks > canonicalTrackCount ? totalTracks - canonicalTrackCount : 0;
    }
  }

  const editions = Array.from(editionMap.values());

  // Sort editions: Original first, then Collector, Anniversary, Deluxe, Remaster, Surround, Live, Standard
  editions.sort((a, b) => {
    if (a.isOriginal && !b.isOriginal) return -1;
    if (b.isOriginal && !a.isOriginal) return 1;
    const catPriority = {
      'Original': 1,
      'Collector': 2,
      'Anniversary': 3,
      'Deluxe': 4,
      'Remaster': 5,
      'Surround': 6,
      'Live': 7,
      'Standard': 8,
    };
    const pA = catPriority[a.category] || 9;
    const pB = catPriority[b.category] || 9;
    if (pA !== pB) return pA - pB;
    return (b.year || 0) - (a.year || 0); // Recent first within same category
  });

  return editions;
}

/**
 * Fetches album (release-group or release) details and tracklist by MBID with real album artwork
 */
export async function fetchMusicBrainzAlbumServer(id, targetReleaseId = null) {
  if (!id) return { album: null, tracks: [] };
  const cacheKey = targetReleaseId ? `album_detail_${id}_${targetReleaseId}` : `album_detail_${id}`;

  return getCachedOrInFlight(cacheKey, async () => {
    try {
      let rgData = null;
      let releases = [];
      let resolvedRgId = id;

      // 1. Try lookup as a release-group, and fetch up to 100 releases in parallel
      try {
        const [rgRes, relListRes] = await Promise.all([
          rateLimitedGet(`${MUSICBRAINZ_BASE}/release-group/${id}`, {
            inc: 'artists+tags+genres+ratings+url-rels+annotation',
          }).catch(() => null),
          rateLimitedGet(`${MUSICBRAINZ_BASE}/release`, {
            'release-group': id,
            limit: 100,
            inc: 'media+labels',
          }).catch(() => null),
        ]);

        if (rgRes?.data) {
          rgData = rgRes.data;
          releases = relListRes?.data?.releases || rgData.releases || [];
        }
      } catch (_) {}

      // 2. If not a release-group, it might be a direct release ID
      if (!rgData) {
        try {
          const directRel = await rateLimitedGet(`${MUSICBRAINZ_BASE}/release/${id}`, {
            inc: 'artists+tags+genres+ratings+url-rels+annotation+media+labels',
          });
          if (directRel?.data) {
            const directData = directRel.data;
            resolvedRgId = directData['release-group']?.id;
            if (resolvedRgId) {
              const [parentRg, siblingRels] = await Promise.all([
                rateLimitedGet(`${MUSICBRAINZ_BASE}/release-group/${resolvedRgId}`, {
                  inc: 'artists+tags+genres+ratings+url-rels+annotation',
                }).catch(() => null),
                rateLimitedGet(`${MUSICBRAINZ_BASE}/release`, {
                  'release-group': resolvedRgId,
                  limit: 100,
                  inc: 'media+labels',
                }).catch(() => null),
              ]);
              rgData = parentRg?.data || null;
              releases = siblingRels?.data?.releases || [directData];
            } else {
              releases = [directData];
            }
          }
        } catch (_) {}
      }

      let albumTitle = rgData?.title;
      let artistCredit = rgData?.['artist-credit']?.map((a) => a.name).join('') || 'Various Artists';
      let artistsList = rgData?.['artist-credit']?.map((a) => ({
        name: a.name,
        id: a.artist?.id || '',
      })) || [{ name: artistCredit, id: '' }];

      // Extract initial Wikidata ID and tags from release-group so description + cover fetch can start IN PARALLEL with tracklist
      const initialRelations = rgData?.relations || [];
      const initialWikidataRel = initialRelations.find((r) => r.type === 'wikidata' || r.url?.resource?.includes('wikidata.org'));
      const initialWikidataId = initialWikidataRel?.url?.resource?.split('/')?.filter(Boolean)?.pop() || null;
      const initialTagsList = (rgData?.tags || []).map((t) => (typeof t === 'string' ? t : t.name)).filter(Boolean);

      const parallelDescriptionPromise = albumTitle
        ? resolveDescription(albumTitle, albumTitle, artistCredit, initialWikidataId, rgData?.annotation, initialTagsList)
        : Promise.resolve(null);

      // Determine canonical original release
      const firstReleaseDate = rgData?.['first-release-date'] || '';
      const canonicalSorted = [...releases].sort((a, b) => {
        if (a.status === 'Official' && b.status !== 'Official') return -1;
        if (b.status === 'Official' && a.status !== 'Official') return 1;
        if (firstReleaseDate) {
          if (a.date === firstReleaseDate && b.date !== firstReleaseDate) return -1;
          if (b.date === firstReleaseDate && a.date !== firstReleaseDate) return 1;
        }
        return (a.date || '9999').localeCompare(b.date || '9999');
      });

      const canonicalOriginal = canonicalSorted[0];
      const canonicalOriginalId = canonicalOriginal?.id;
      const canonicalOriginalDate = canonicalOriginal?.date || firstReleaseDate || null;
      const canonicalOriginalYear = canonicalOriginalDate ? new Date(canonicalOriginalDate).getFullYear() : null;

      // Build clustered, deduplicated editions
      const editions = clusterEditions(releases, albumTitle, firstReleaseDate, canonicalOriginalId);

      // Backwards-compatible variations list
      const variations = editions.map((e) => ({
        id: e.id,
        title: e.title,
        date: e.date || 'Unknown',
        year: e.year,
        country: e.countries?.[0] || 'Global',
        status: e.status || 'Official',
        isOriginal: e.isOriginal,
        label: e.editionName,
      }));

      // Prioritize releases that are verified to contain tracks first to hit on attempt #1
      const trackBearingSorted = [...canonicalSorted].sort((a, b) => {
        const aHasTracks = (a.media || []).some((m) => (m['track-count'] || 0) > 0) ? 1 : 0;
        const bHasTracks = (b.media || []).some((m) => (m['track-count'] || 0) > 0) ? 1 : 0;
        return bHasTracks - aHasTracks;
      });

      // Determine release candidates: targetReleaseId takes precedence, followed by track-bearing canonical releases
      let releaseCandidates = [];
      if (targetReleaseId) {
        releaseCandidates = [targetReleaseId, ...trackBearingSorted.filter((r) => r.id !== targetReleaseId).map((r) => r.id)];
      } else {
        releaseCandidates = trackBearingSorted.map((r) => r.id);
        if (!rgData && !releaseCandidates.includes(id)) {
          releaseCandidates.unshift(id);
        }
      }

      // Fetch the tracks of the release (try candidate releases)
      let tracks = [];
      let relData = null;
      let successfulReleaseId = null;

      for (const candId of releaseCandidates.slice(0, 3)) {
        try {
          const relRes = await rateLimitedGet(`${MUSICBRAINZ_BASE}/release/${candId}`, {
            inc: 'recordings+artist-credits+tags+genres+ratings+url-rels+annotation+media',
          });
          const currentRel = relRes.data;
          if (!relData) relData = currentRel;
          if (!albumTitle) albumTitle = currentRel.title;
          if (!artistCredit || artistCredit === 'Various Artists') {
            artistCredit = currentRel['artist-credit']?.map((a) => a.name).join('') || 'Various Artists';
            artistsList = currentRel['artist-credit']?.map((a) => ({
              name: a.name,
              id: a.artist?.id || '',
            })) || [{ name: artistCredit, id: '' }];
          }

          const candidateTracks = [];
          const media = currentRel.media || [];
          for (const m of media) {
            for (const t of m.tracks || []) {
              const recId = t.recording?.id || t.id;
              const trackTitle = t.title || t.recording?.title || 'Track';
              const trackArtists = (t['artist-credit'] && t['artist-credit'].length > 0)
                ? t['artist-credit'].map((a) => ({ name: a.name, id: a.artist?.id || '' }))
                : artistsList;

              let side = null;
              let sideNumber = null;
              const rawNum = String(t.number || '').trim();
              const sideAlphaNumMatch = rawNum.match(/^([A-Za-z])(\d+)$/);
              const sideAlphaMatch = rawNum.match(/^([A-Za-z])$/);
              if (sideAlphaNumMatch) {
                side = sideAlphaNumMatch[1].toUpperCase();
                sideNumber = parseInt(sideAlphaNumMatch[2], 10);
              } else if (sideAlphaMatch) {
                side = sideAlphaMatch[1].toUpperCase();
                sideNumber = t.position || 1;
              }

              candidateTracks.push({
                id: recId,
                trackID: recId,
                trackId: recId,
                title: trackTitle,
                name: trackTitle,
                pos: t.position || candidateTracks.length + 1,
                trackNumber: t.number || String(t.position || candidateTracks.length + 1),
                side: side,
                sideNumber: sideNumber,
                sideLabel: side ? `Side ${side}` : null,
                disc: m.position || 1,
                discTitle: m.title || '',
                discFormat: m.format || 'Disc',
                duration: t.length || t.recording?.length || 0,
                duration_ms: t.length || t.recording?.length || 0,
                artist: trackArtists,
                artists: trackArtists,
                trackURI: `musicbrainz:track:${recId}`,
                spoURL: `https://open.spotify.com/search/${encodeURIComponent(trackTitle + ' ' + artistCredit)}`,
                YTURL: `https://www.youtube.com/results?search_query=${encodeURIComponent(trackTitle + ' ' + artistCredit)}`,
              });
            }
          }

          if (candidateTracks.length > 0) {
            tracks = candidateTracks;
            relData = currentRel;
            successfulReleaseId = candId;
            break;
          }
        } catch (relErr) {
          console.warn(`Could not load release tracks for ${candId}:`, relErr.message);
        }
      }

      // Extra fallback: query recordings by release-group or album name if tracks still empty
      if (tracks.length === 0 && (albumTitle || rgData?.id)) {
        try {
          const queryTerm = rgData?.id ? `rgid:${rgData.id}` : `release:"${albumTitle}" AND artist:"${artistCredit}"`;
          const recSearch = await rateLimitedGet(`${MUSICBRAINZ_BASE}/recording`, {
            query: queryTerm,
            limit: 30,
          });
          const foundRecordings = recSearch.data?.recordings || [];
          tracks = foundRecordings.map((rec, idx) => ({
            id: rec.id,
            trackID: rec.id,
            trackId: rec.id,
            title: rec.title,
            name: rec.title,
            pos: idx + 1,
            duration: rec.length || 0,
            duration_ms: rec.length || 0,
            artist: artistsList,
            artists: artistsList,
            trackURI: `musicbrainz:track:${rec.id}`,
            spoURL: `https://open.spotify.com/search/${encodeURIComponent(rec.title + ' ' + artistCredit)}`,
            YTURL: `https://www.youtube.com/results?search_query=${encodeURIComponent(rec.title + ' ' + artistCredit)}`,
          }));
        } catch (_) {}
      }

      // Resolve real album artwork: Main canonical release-group cover takes precedence when page is opened
      const targetCoverRgId = rgData?.id || relData?.['release-group']?.id || relData?.id || resolvedRgId || id;
      const mainCoverUrl = await resolveOpenAlbumCover(albumTitle, artistCredit, targetCoverRgId, null);

      // Only resolve edition-specific cover if the user explicitly requested a specific target release
      let coverUrl = mainCoverUrl;
      let editionCoverUrl = null;
      if (targetReleaseId) {
        editionCoverUrl = await resolveOpenAlbumCover(albumTitle, artistCredit, targetCoverRgId, targetReleaseId);
        coverUrl = editionCoverUrl || mainCoverUrl;
      }

      // Active release date & year based on the selected release
      const activeReleaseDate = relData?.date || canonicalOriginalDate || firstReleaseDate || null;
      let activeReleaseYear = null;
      if (activeReleaseDate) {
        const parsed = new Date(activeReleaseDate).getFullYear();
        if (!isNaN(parsed)) activeReleaseYear = parsed;
      }

      // Combine relations, tags & official curated genres
      const allRelations = [...(rgData?.relations || []), ...(relData?.relations || [])];
      const allTagsList = [...(rgData?.tags || []), ...(relData?.tags || [])];
      const allGenresList = [...(rgData?.genres || []), ...(relData?.genres || [])];

      const categorizedTags = categorizeTags(allTagsList, allGenresList);
      const primaryGenre = categorizedTags.genres[0]?.name || categorizedTags.styles[0]?.name || sanitizeGenreTags(allTagsList)[0] || null;
      const albumGenres = categorizedTags.genres.length > 0
        ? categorizedTags.genres.map((g) => g.name)
        : sanitizeGenreTags(allTagsList).slice(0, 6);

      const tagMap = new Map();
      for (const t of allTagsList) {
        const name = typeof t === 'string' ? t : t.name;
        if (!name) continue;
        const count = (typeof t === 'object' && t.count) || 1;
        tagMap.set(name, (tagMap.get(name) || 0) + count);
      }
      const allTags = categorizedTags.allWithCounts || Array.from(tagMap.entries()).map(([name, count]) => ({ name, count }));
      const tags = categorizedTags.allFlatNames || Array.from(tagMap.keys());

      // Calculate total duration in milliseconds
      const totalDurationMs = tracks.reduce((acc, t) => acc + (t.duration_ms || t.duration || 0), 0);

      // Extract Wikidata ID prioritizing canonical release-group relation
      const wikidataRel = (rgData?.relations || allRelations).find((r) => r.type === 'wikidata' || r.url?.resource?.includes('wikidata.org'));
      const wikidataId = wikidataRel?.url?.resource?.split('/')?.filter(Boolean)?.pop() || null;

      // Resolve rich description / review background (reuse parallel fetch if started, else resolve)
      const description = (await parallelDescriptionPromise) ||
        await resolveDescription(albumTitle, albumTitle, artistCredit, wikidataId, rgData?.annotation || relData?.annotation, tags);

      // Parse external links
      const externalLinks = parseExternalLinks(allRelations, {
        title: albumTitle,
        artist: artistCredit,
        type: rgData ? 'release-group' : 'release',
        mbid: id,
      });

      // Rating / Reviews info
      const rawRating = rgData?.rating || relData?.rating;
      const rating = rawRating
        ? {
            value: rawRating.value !== undefined ? rawRating.value : null,
            votesCount: rawRating['votes-count'] || 0,
          }
        : null;

      const activeEditionObj = editions.find((e) => e.id === successfulReleaseId) ||
        editions.find((e) => (e.pressings || []).some((p) => p.id === successfulReleaseId)) ||
        editions.find((e) => e.id === targetReleaseId) ||
        editions.find((e) => (e.pressings || []).some((p) => p.id === targetReleaseId)) ||
        editions[0] || null;

      const album = {
        id: id,
        name: albumTitle || 'Album',
        title: albumTitle || 'Album',
        artists: artistsList,
        artist: artistsList,
        images: [
          { url: coverUrl, width: 600, height: 600 },
          ...(mainCoverUrl && mainCoverUrl !== coverUrl ? [{ url: mainCoverUrl, width: 600, height: 600 }] : [])
        ],
        coverArt: coverUrl,
        mainCoverArt: mainCoverUrl,
        editionCoverArt: editionCoverUrl,
        url: coverUrl,
        release_date: activeReleaseDate || 'Unknown',
        releaseDate: activeReleaseDate || null,
        country: relData?.country || relData?.['release-events']?.[0]?.area?.name || null,
        releaseYear: activeReleaseYear,
        originalReleaseDate: canonicalOriginalDate || firstReleaseDate || null,
        originalReleaseYear: canonicalOriginalYear,
        total_tracks: tracks.length,
        totalDurationMs: totalDurationMs,
        primaryGenre: primaryGenre,
        genres: albumGenres,
        categorizedTags: categorizedTags,
        tags: tags,
        allTags: allTags,
        description: description,
        rating: rating,
        externalLinks: externalLinks,
        external_urls: {
          spotify: `https://open.spotify.com/search/${encodeURIComponent((albumTitle || '') + ' ' + artistCredit + ' album')}`,
          musicbrainz: `https://musicbrainz.org/${rgData ? 'release-group' : 'release'}/${id}`,
        },
        uri: `musicbrainz:album:${id}`,
        selectedReleaseId: targetReleaseId || null,
        activeEdition: activeEditionObj,
        editions: editions,
        variations: variations,
      };

      return { album, tracks };
    } catch (error) {
      console.error(`Failed to fetch MusicBrainz album for ID "${id}":`, error.message);
      return { album: null, tracks: [] };
    }
  });
}

/**
 * Recommendations generator using MusicBrainz genre/tag queries with real artwork
 */
export async function getMusicBrainzRecommendations(genre = 'pop', limit = 12) {
  const cleanGenre = (genre || 'pop').replace(/_music$/i, '').replace(/_/g, ' ');
  const cacheKey = `rec_genre_${cleanGenre}_${limit}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  try {
    const response = await rateLimitedGet(`${MUSICBRAINZ_BASE}/recording/`, {
      query: `tag:"${cleanGenre}"`,
      limit: limit,
    });

    const recordings = response.data?.recordings || [];
    if (!recordings.length) {
      // Fallback search without tag prefix
      return searchMusicBrainzTracksServer(cleanGenre, limit);
    }

    const results = await Promise.all(
      recordings.map(async (rec) => {
        const artistCredit = rec['artist-credit']?.map((a) => a.name).join('') || 'Unknown Artist';
        const artistsList = rec['artist-credit']?.map((a) => ({
          name: a.name,
          id: a.artist?.id || a.id || '',
        })) || [{ name: artistCredit, id: '' }];

        const primaryRelease = rec.releases?.[0];
        const rgId = primaryRelease?.['release-group']?.id;
        const relId = primaryRelease?.id;
        const coverUrl = await resolveOpenTrackCover(rec.title, artistCredit, rgId, relId);

        let releaseDate = primaryRelease?.date || rec['first-release-date'] || null;
        let releaseYear = null;
        if (releaseDate) {
          const parsed = new Date(releaseDate).getFullYear();
          if (!isNaN(parsed)) releaseYear = parsed;
        }

        const queryForLinks = `${rec.title} ${artistCredit}`;

        return {
          id: rec.id,
          trackId: rec.id,
          title: rec.title,
          name: rec.title,
          artist: artistsList,
          artists: artistsList,
          album: primaryRelease?.title || rec.title,
          albumID: rgId || relId || rec.id,
          coverArt: coverUrl,
          url: coverUrl,
          releaseDate: releaseDate,
          releaseYear: releaseYear,
          durationMs: rec.length || 0,
          popularity: rec.score ? Math.min(100, Math.max(60, rec.score)) : 80,
          explicit: false,
          spoURL: `https://open.spotify.com/search/${encodeURIComponent(queryForLinks)}`,
          YTURL: `https://www.youtube.com/results?search_query=${encodeURIComponent(queryForLinks)}`,
          trackURI: `musicbrainz:track:${rec.id}`,
          type: 'track',
        };
      })
    );

    setCached(cacheKey, results);
    return results;
  } catch (error) {
    console.error(`Failed to fetch MusicBrainz recommendations for genre "${genre}":`, error.message);
    return [];
  }
}

// Backward-compatible Spotify aliases (pulled plug, machinery intact)
export async function getSpotifyToken() {
  return 'musicbrainz-public-session';
}

export async function fetchSpotifyDataServer(type, id) {
  if (type === 'track') {
    return await fetchMusicBrainzTrackServer(id);
  }
  if (type === 'artist') {
    return await fetchMusicBrainzArtistServer(id);
  }
  if (type === 'album') {
    const { album } = await fetchMusicBrainzAlbumServer(id);
    return album;
  }
  if (type === 'playlist') {
    return null;
  }
  return null;
}

export async function searchSpotifyTrackServer(query) {
  return await searchMusicBrainzTrackServer(query);
}

export async function searchSpotifyTracksServer(query, limit = 6) {
  return await searchMusicBrainzTracksServer(query, limit);
}

export async function fetchReleasePage(artist, offset) {
  const { data } = await rateLimitedGet(`${MUSICBRAINZ_BASE}/release-group`, {
    artist, type: 'album|ep|single', limit: 100, offset,
  });
  return data['release-groups'];
}
