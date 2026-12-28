const CACHE_TTL_MS = 15 * 60 * 1000;
const cache = new Map();

function getCached(key) {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expires) {
    cache.delete(key);
    return null;
  }
  return entry.value;
}

function setCached(key, value) {
  if (cache.size > 300) {
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }
  cache.set(key, { value, expires: Date.now() + CACHE_TTL_MS });
}

function upscaleArtwork(url) {
  if (!url) return '';
  return url.replace(/\/\d+x\d+bb\./, '/400x400bb.');
}

function mapItunesTrack(item) {
  const trackName = item.trackName || 'Untitled';
  const artistName = item.artistName || 'Unknown Artist';
  const spotifySearch = `https://open.spotify.com/search/${encodeURIComponent(`${trackName} ${artistName}`)}`;
  return {
    trackId: `it_${item.trackId}`,
    trackName,
    artistName,
    albumName: item.collectionName || '',
    year: item.releaseDate ? Number(item.releaseDate.slice(0, 4)) || null : null,
    popularity: 60,
    artworkUrl: upscaleArtwork(item.artworkUrl100 || item.artworkUrl60),
    previewUrl: item.previewUrl || '',
    trackUrl: spotifySearch,
    appleUrl: item.trackViewUrl || '',
    language: item.primaryGenreName || 'World',
    vibe: inferGenreVibe(item.primaryGenreName, trackName),
    durationMs: item.trackTimeMillis || 0,
    source: 'global-live'
  };
}

function inferGenreVibe(genre = '', trackName = '') {
  const g = `${genre} ${trackName}`.toLowerCase();
  if (g.includes('hip-hop') || g.includes('rap') || g.includes('drill')) return 'rap';
  if (g.includes('kuthu') || g.includes('dance') || g.includes('electronic') || g.includes('house') || g.includes('remix') || g.includes('party')) return 'dance';
  if (g.includes('rock') || g.includes('metal') || g.includes('punk') || g.includes('mass') || g.includes('hukum') || g.includes('action')) return 'intense';
  if (g.includes('classical') || g.includes('instrumental') || g.includes('bgm') || g.includes('score') || g.includes('theme')) return 'instrumental';
  if (g.includes('lofi') || g.includes('lo-fi') || g.includes('chill') || g.includes('r&b') || g.includes('soul') || g.includes('jazz') || g.includes('blues')) return 'chill';
  if (g.includes('folk') || g.includes('acoustic') || g.includes('singer')) return 'acoustic';
  if (g.includes('love') || g.includes('kadhal') || g.includes('melody') || g.includes('roman')) return 'love';
  return '';
}

function dedupeKey(item) {
  const cleanTitle = (item.trackName || '')
    .toLowerCase()
    .replace(/\(from.*?\)|\[from.*?\]|\(feat.*?\)|\[feat.*?\]|\(tamil.*?\)|\[tamil.*?\]/gi, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  const primaryArtist = (item.artistName || '').toLowerCase().split(/[,&]|feat\./)[0].trim();
  return `${cleanTitle}|${primaryArtist}`;
}

async function fetchJson(url) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4500);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json', 'User-Agent': 'VibeWaveMusic/3.0' }
    });
    if (!res.ok) throw new Error(`Upstream HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timeout);
  }
}

export async function searchGlobalSongs({ q = '', country = 'IN', limit = 20 }) {
  const term = String(q || '').trim();
  if (!term) return [];
  const safeLimit = Math.max(1, Math.min(Number(limit) || 20, 30));
  const safeCountry = /^[A-Z]{2}$/i.test(country) ? country.toUpperCase() : 'US';
  const cacheKey = `search:${safeCountry}:${safeLimit}:${term.toLowerCase()}`;
  const hit = getCached(cacheKey);
  if (hit) return hit;

  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&entity=song&media=music&country=${safeCountry}&limit=${Math.min(40, safeLimit * 2)}`;
  const data = await fetchJson(url);
  const rawResults = (data?.results || []).filter(item => item.trackName && item.artistName).map(mapItunesTrack);
  const seen = new Set();
  const results = [];
  for (const r of rawResults) {
    const key = dedupeKey(r);
    if (seen.has(key)) continue;
    seen.add(key);
    results.push(r);
  }

  // If regional store returns few results, try US storefront for global coverage
  if (results.length < 6 && safeCountry !== 'US') {
    try {
      const usData = await fetchJson(`https://itunes.apple.com/search?term=${encodeURIComponent(term)}&entity=song&media=music&country=US&limit=${safeLimit}`);
      for (const item of (usData?.results || [])) {
        if (!item.trackName || !item.artistName) continue;
        const mapped = mapItunesTrack(item);
        const key = dedupeKey(mapped);
        if (!seen.has(key)) {
          seen.add(key);
          results.push(mapped);
        }
      }
    } catch { /* Keep regional results */ }
  }

  const trimmed = results.slice(0, safeLimit);
  setCached(cacheKey, trimmed);
  return trimmed;
}

export async function resolvePreview({ trackName = '', artistName = '', country = 'IN' }) {
  const cleanTitle = String(trackName || '').replace(/\(from.*?\)|\[from.*?\]/gi, '').trim();
  const primaryArtist = String(artistName || '').split(',')[0].trim();
  if (!cleanTitle) return { previewUrl: '', artworkUrl: '', appleUrl: '' };

  const cacheKey = `prev:${country}:${cleanTitle.toLowerCase()}:${primaryArtist.toLowerCase()}`;
  const hit = getCached(cacheKey);
  if (hit) return hit;

  const queries = primaryArtist ? [`${cleanTitle} ${primaryArtist}`.trim(), cleanTitle] : [cleanTitle];
  const stores = country === 'US' ? ['US', 'IN'] : [country, 'US'];
  for (const query of queries) {
    for (const store of stores) {
      try {
        const url = `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&entity=song&media=music&country=${store}&limit=5`;
        const data = await fetchJson(url);
        const candidates = (data?.results || []).filter(item => item.previewUrl);
        if (candidates.length) {
          const lowerTitle = cleanTitle.toLowerCase();
          const best = candidates.find(c => (c.trackName || '').toLowerCase().includes(lowerTitle.slice(0, Math.min(lowerTitle.length, 10)))) || candidates[0];
          const resolved = {
            previewUrl: best.previewUrl,
            artworkUrl: upscaleArtwork(best.artworkUrl100 || best.artworkUrl60),
            appleUrl: best.trackViewUrl || ''
          };
          setCached(cacheKey, resolved);
          return resolved;
        }
      } catch { /* Try next store/query */ }
    }
  }

  const empty = { previewUrl: '', artworkUrl: '', appleUrl: '' };
  setCached(cacheKey, empty);
  return empty;
}
