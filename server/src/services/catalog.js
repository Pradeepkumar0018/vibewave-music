import { readFile } from 'node:fs/promises';
import { parse } from 'csv-parse/sync';
import { catalogPath } from '../config.js';

export const MOOD_TARGETS = {
  happy: { valence: 0.80, energy: 0.72, danceability: 0.72, acousticness: 0.28, tempo: 122 },
  calm: { valence: 0.56, energy: 0.28, danceability: 0.44, acousticness: 0.68, tempo: 88 },
  sad: { valence: 0.22, energy: 0.30, danceability: 0.42, acousticness: 0.58, tempo: 84 },
  angry: { valence: 0.26, energy: 0.89, danceability: 0.60, acousticness: 0.12, tempo: 138 },
  neutral: { valence: 0.50, energy: 0.48, danceability: 0.55, acousticness: 0.42, tempo: 105 },
  surprised: { valence: 0.76, energy: 0.86, danceability: 0.76, acousticness: 0.16, tempo: 132 },
  fearful: { valence: 0.20, energy: 0.42, danceability: 0.40, acousticness: 0.45, tempo: 96 },
  disgust: { valence: 0.30, energy: 0.62, danceability: 0.50, acousticness: 0.25, tempo: 112 }
};

export const VIBE_KEYS = ['all', 'love', 'rap', 'dance', 'chill', 'acoustic', 'intense', 'instrumental'];

const clamp = (n, low, high) => Math.max(low, Math.min(high, n));

function detectVibe(song) {
  if (song.instrumentalness >= 0.35) return 'instrumental';
  if (song.speechiness >= 0.19) return 'rap';
  if (song.energy >= 0.78 && song.valence <= 0.52) return 'intense';
  if (song.danceability >= 0.68 && song.energy >= 0.62) return 'dance';
  if (song.acousticness >= 0.52 && song.energy <= 0.56) return 'acoustic';
  if (song.valence >= 0.38 && song.valence <= 0.78 && song.energy >= 0.25 && song.energy <= 0.65 && song.tempo >= 70 && song.tempo <= 130) return 'love';
  if (song.energy <= 0.50 && song.tempo <= 114) return 'chill';
  return song.valence >= 0.55 ? 'dance' : 'chill';
}

function detectAllVibes(song) {
  const tags = [];
  if (song.speechiness >= 0.16) tags.push('rap');
  if (song.instrumentalness >= 0.28) tags.push('instrumental');
  if (song.acousticness >= 0.48) tags.push('acoustic');
  if (song.danceability >= 0.64 && song.energy >= 0.58) tags.push('dance');
  if (song.energy >= 0.74 && song.valence <= 0.58) tags.push('intense');
  if (song.energy <= 0.50) tags.push('chill');
  if (song.valence >= 0.32 && song.valence <= 0.80 && song.energy >= 0.20 && song.energy <= 0.70 && song.speechiness < 0.22) tags.push('love');
  if (!tags.length) tags.push(detectVibe(song));
  return tags;
}

function normalizeLanguage(raw) {
  const clean = (raw || '').trim();
  if (!clean || clean.toLowerCase() === 'unknown') return 'Global';
  return clean;
}

let cached;
let cachedById;
let cachedMeta;

export async function getCatalog() {
  if (cached) return cached;
  const text = await readFile(catalogPath, 'utf8');
  const rows = parse(text, { columns: true, skip_empty_lines: true, relax_quotes: true });
  const byId = new Map();
  const langCounts = {};
  const vibeCounts = Object.fromEntries(VIBE_KEYS.map(key => [key, 0]));
  let minYear = 9999;
  let maxYear = 0;

  const list = [];
  for (const row of rows) {
    if (!row.track_id || byId.has(row.track_id)) continue;
    const year = Number(row.year) || null;
    if (year && year > 1900 && year < 2100) {
      if (year < minYear) minYear = year;
      if (year > maxYear) maxYear = year;
    }
    const song = {
      trackId: row.track_id,
      trackName: row.track_name || 'Untitled',
      artistName: row.artist_name || 'Unknown Artist',
      albumName: row.album_name || '',
      year,
      popularity: Number(row.popularity) || 0,
      artworkUrl: row.artwork_url || '',
      trackUrl: row.track_url || '',
      previewUrl: row.preview_url || '',
      language: normalizeLanguage(row.language),
      valence: Number(row.valence) || 0,
      energy: Number(row.energy) || 0,
      danceability: Number(row.danceability) || 0,
      acousticness: Number(row.acousticness) || 0,
      instrumentalness: Number(row.instrumentalness) || 0,
      speechiness: Number(row.speechiness) || 0,
      liveness: Number(row.liveness) || 0,
      loudness: Number(row.loudness) || -10,
      tempo: Math.round(Number(row.tempo) || 0),
      mode: Number(row.mode) === 1 ? 'Major' : 'Minor',
      durationMs: Math.round(Number(row.duration_ms) || 0),
      key: Number(row.key) >= 0 ? Number(row.key) : null
    };
    song.vibe = detectVibe(song);
    song.vibes = detectAllVibes(song);
    langCounts[song.language] = (langCounts[song.language] || 0) + 1;
    vibeCounts.all += 1;
    for (const tag of song.vibes) vibeCounts[tag] = (vibeCounts[tag] || 0) + 1;
    byId.set(song.trackId, song);
    list.push(song);
  }

  cached = list;
  cachedById = byId;
  cachedMeta = {
    totalTracks: list.length,
    yearRange: [minYear === 9999 ? 1971 : minYear, maxYear === 0 ? 2024 : maxYear],
    languages: Object.entries(langCounts)
      .sort((a, b) => {
        if (a[0] === 'Tamil') return -1;
        if (b[0] === 'Tamil') return 1;
        return b[1] - a[1];
      })
      .map(([name, count]) => ({ name, count })),
    vibes: VIBE_KEYS.map(key => ({ key, count: vibeCounts[key] || 0 }))
  };
  return cached;
}

export async function getCatalogMeta() {
  await getCatalog();
  return cachedMeta;
}

export async function getCatalogByIds(ids = []) {
  await getCatalog();
  return ids.map(id => cachedById.get(id)).filter(Boolean);
}

export function moodTarget(mood) {
  return MOOD_TARGETS[(mood || 'happy').toLowerCase()] || MOOD_TARGETS.happy;
}

function blendedTarget(mood, blendMood, blendWeight = 0) {
  const a = moodTarget(mood);
  const w = clamp(Number(blendWeight) || 0, 0, 1);
  if (!blendMood || w <= 0 || blendMood.toLowerCase() === (mood || '').toLowerCase()) return a;
  const b = moodTarget(blendMood);
  return {
    valence: a.valence * (1 - w) + b.valence * w,
    energy: a.energy * (1 - w) + b.energy * w,
    danceability: a.danceability * (1 - w) + b.danceability * w,
    acousticness: a.acousticness * (1 - w) + b.acousticness * w,
    tempo: a.tempo * (1 - w) + b.tempo * w
  };
}

const OTHER_LANG_PATTERNS = {
  tamil: /\b(telugu|malayalam|kannada|hindi|bengali|punjabi|marathi|gujarati|bhojpuri|odia|assamese)\b|\b(nenevaro|nuvvu|nuvve|prema|premisthe|neeve|gundellona|pelli|manasu|povodhe|evare|cheliya|oore|emiti|kotha|hrudayam|priyaa|bangaaram)\b/i,
  telugu: /\b(tamil|malayalam|kannada|hindi|punjabi|bengali|marathi)\b/i,
  malayalam: /\b(tamil|telugu|kannada|hindi|punjabi|bengali|marathi)\b/i,
  hindi: /\b(tamil|telugu|malayalam|kannada|bengali|marathi)\b/i
};

function isLikelyWrongLanguage(song, selectedLanguage) {
  const pattern = OTHER_LANG_PATTERNS[selectedLanguage];
  if (!pattern) return false;
  const text = `${song.trackName} ${song.albumName}`;
  return pattern.test(text);
}

function matchEra(song, era) {
  if (!era || era === 'all') return true;
  const y = song.year || 0;
  if (!y) return false;
  if (era === 'genz' || era === 'modern') return y >= 2019;
  if (era === '2010s') return y >= 2010 && y <= 2018;
  if (era === '90s') return y >= 1990 && y <= 2009;
  if (era === 'classic') return y <= 1999;
  return true;
}

function filterPool(catalog, { language, vibe, q, era }) {
  let pool = catalog;
  const selectedLanguage = (language || 'Tamil').trim().toLowerCase();
  if (selectedLanguage && selectedLanguage !== 'all' && selectedLanguage !== 'world') {
    const langFiltered = pool.filter(song => song.language.toLowerCase() === selectedLanguage && !isLikelyWrongLanguage(song, selectedLanguage));
    if (langFiltered.length >= 12) pool = langFiltered;
    else {
      const loose = pool.filter(song => song.language.toLowerCase() === selectedLanguage);
      if (loose.length) pool = loose;
    }
  }

  const selectedVibe = (vibe || 'all').trim().toLowerCase();
  if (selectedVibe && selectedVibe !== 'all') {
    const primaryFiltered = pool.filter(song => song.vibe === selectedVibe);
    const anyFiltered = primaryFiltered.length >= 24
      ? primaryFiltered
      : pool.filter(song => song.vibe === selectedVibe || song.vibes.includes(selectedVibe));
    if (anyFiltered.length) pool = anyFiltered;
  }

  if (era && era !== 'all') {
    const eraFiltered = pool.filter(song => matchEra(song, era));
    if (eraFiltered.length >= 12) pool = eraFiltered;
  }

  const query = (q || '').trim().toLowerCase();
  if (query) {
    pool = pool.filter(song => `${song.trackName} ${song.artistName} ${song.albumName} ${song.language} ${song.vibe}`.toLowerCase().includes(query));
  }
  return pool;
}

function scoreSong(song, target, targetBpm = 0) {
  let dist =
    Math.abs(song.valence - target.valence) * 0.42 +
    Math.abs(song.energy - target.energy) * 0.30 +
    Math.abs(song.acousticness - target.acousticness) * 0.14 +
    Math.abs(song.danceability - target.danceability) * 0.14;
  if (targetBpm > 0 && song.tempo > 0) {
    const bpmDiff = Math.min(Math.abs(song.tempo - targetBpm), Math.abs(song.tempo * 2 - targetBpm), Math.abs(song.tempo - targetBpm * 2));
    dist += Math.min(bpmDiff / 120, 0.65) * 0.38;
  }
  return clamp(1 - dist, 0, 1);
}

export async function recommend({ mood, blendMood, blendWeight, language, vibe, q, bpm, era, limit = 16 }) {
  const catalog = await getCatalog();
  const target = blendedTarget(mood, blendMood, blendWeight);
  const targetBpm = Number(bpm) > 40 && Number(bpm) < 230 ? Number(bpm) : 0;
  const pool = filterPool(catalog, { language, vibe, q, era });
  const maxItems = clamp(Number(limit) || 16, 4, 30);

  return pool
    .map(song => ({ ...song, match: Math.round(scoreSong(song, target, targetBpm) * 100) }))
    .sort((a, b) => (b.match + b.popularity * 0.12) - (a.match + a.popularity * 0.12))
    .slice(0, maxItems);
}

function hashSeed(input) {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export async function buildJourney({ fromMood = 'sad', toMood = 'happy', steps = 6, language = 'Tamil', vibe = 'all', era = 'all', bpm = 0, seed = '' }) {
  const catalog = await getCatalog();
  const count = clamp(Number(steps) || 6, 4, 10);
  const start = moodTarget(fromMood);
  const end = moodTarget(toMood);
  const targetBpm = Number(bpm) > 40 && Number(bpm) < 230 ? Number(bpm) : 0;

  let pool = filterPool(catalog, { language, vibe, era });
  if (pool.length < count * 2) pool = filterPool(catalog, { language, era });
  if (pool.length < count * 2) pool = filterPool(catalog, { language });
  if (pool.length < count) pool = catalog;

  const seedNum = seed ? hashSeed(String(seed)) : Math.floor(Math.random() * 10000);
  const usedIds = new Set();
  const artistUses = new Map();
  const journeySongs = [];
  const arcTargets = [];

  for (let step = 0; step < count; step++) {
    const rawT = count === 1 ? 1 : step / (count - 1);
    const t = rawT * rawT * (3 - 2 * rawT); // smoothstep ease for natural emotional shift
    const target = {
      valence: start.valence + (end.valence - start.valence) * t,
      energy: start.energy + (end.energy - start.energy) * t,
      danceability: start.danceability + (end.danceability - start.danceability) * t,
      acousticness: start.acousticness + (end.acousticness - start.acousticness) * t,
      tempo: targetBpm ? targetBpm : start.tempo + (end.tempo - start.tempo) * t
    };
    arcTargets.push({
      step: step + 1,
      progress: Math.round(rawT * 100),
      valence: Number(target.valence.toFixed(2)),
      energy: Number(target.energy.toFixed(2)),
      tempo: Math.round(target.tempo)
    });

    const prev = journeySongs[journeySongs.length - 1];
    let bestCandidates = [];
    for (let i = 0; i < pool.length; i++) {
      const song = pool[i];
      if (usedIds.has(song.trackId)) continue;
      let score = scoreSong(song, target, target.tempo);
      // Smooth DJ transition penalty relative to previous song
      if (prev) {
        const energyJump = Math.abs(song.energy - prev.energy);
        const tempoJump = song.tempo && prev.tempo ? Math.abs(song.tempo - prev.tempo) / 140 : 0.1;
        score -= (energyJump * 0.18 + Math.min(tempoJump, 0.5) * 0.16);
      }
      // Encourage variety across artists
      const primaryArtist = song.artistName.split(',')[0].trim().toLowerCase();
      score -= (artistUses.get(primaryArtist) || 0) * 0.18;
      // Gentle popularity balance + slight variety jitter from seed
      score += song.popularity / 520;
      const jitter = ((seedNum + i * 31 + step * 97) % 100) / 3600;
      score += jitter;
      bestCandidates.push({ song, score, primaryArtist });
    }
    bestCandidates.sort((a, b) => b.score - a.score);
    const pickPool = bestCandidates.slice(0, 6);
    const chosen = pickPool[(seedNum + step * 7) % pickPool.length] || bestCandidates[0];
    if (!chosen) break;

    usedIds.add(chosen.song.trackId);
    artistUses.set(chosen.primaryArtist, (artistUses.get(chosen.primaryArtist) || 0) + 1);

    let smoothness = 96;
    if (prev) {
      const jump = Math.abs(chosen.song.energy - prev.energy) * 0.55 + (chosen.song.tempo && prev.tempo ? Math.min(Math.abs(chosen.song.tempo - prev.tempo) / 100, 0.8) * 0.45 : 0.1);
      smoothness = Math.round(clamp(100 - jump * 62, 52, 99));
    }
    journeySongs.push({
      ...chosen.song,
      step: step + 1,
      match: Math.round(clamp(scoreSong(chosen.song, target, target.tempo) * 100, 40, 99)),
      transitionScore: smoothness
    });
  }

  return {
    fromMood,
    toMood,
    language,
    vibe,
    steps: journeySongs.length,
    seed: String(seedNum),
    avgSmoothness: journeySongs.length > 1
      ? Math.round(journeySongs.slice(1).reduce((s, item) => s + item.transitionScore, 0) / (journeySongs.length - 1))
      : 100,
    arcTargets,
    songs: journeySongs
  };
}

function normalizeTitleKey(name = '') {
  return String(name)
    .toLowerCase()
    .replace(/\(from.*?\)|\[from.*?\]|\(.*?version.*?\)|-.*?(from|remix|version).*$/gi, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export async function getBlindGems({ mood = 'happy', language = 'All', vibe = 'all', era = 'genz', exclude = '', excludeTitles = '', count = 6 }) {
  const catalog = await getCatalog();
  const target = moodTarget(mood);
  const selectedLanguage = (language || 'All').trim().toLowerCase();
  const excludedIds = new Set(String(exclude || '').split(',').map(s => s.trim()).filter(Boolean));
  const excludedTitleKeys = new Set(String(excludeTitles || '').split('|').map(s => normalizeTitleKey(s)).filter(Boolean));

  let pool = filterPool(catalog, { language, vibe, era });
  if (pool.length < 18) pool = filterPool(catalog, { language, era });
  if (pool.length < 18) pool = filterPool(catalog, { language });
  if (selectedLanguage && selectedLanguage !== 'all' && selectedLanguage !== 'world') {
    const strictLang = pool.filter(song => song.language.toLowerCase() === selectedLanguage && !isLikelyWrongLanguage(song, selectedLanguage));
    if (strictLang.length >= 6) pool = strictLang;
  }

  const limit = clamp(Number(count) || 6, 3, 12);
  const freshPool = pool.filter(song => !excludedIds.has(song.trackId) && !excludedTitleKeys.has(normalizeTitleKey(song.trackName)));
  const activePool = freshPool.length >= limit ? freshPool : pool.filter(song => !excludedIds.has(song.trackId));
  const finalPool = activePool.length >= limit ? activePool : pool;

  const scored = finalPool
    .filter(song => song.tempo > 50 && (era === '90s' || era === 'classic' ? true : (song.year || 2000) >= 2000 || era === 'all'))
    .map(song => {
      const pop = song.popularity || 25;
      // Sweet spot: underrated trending gems rather than 0-popularity obscure rips
      const popBonus = era === 'genz'
        ? (pop >= 20 && pop <= 78 ? 0.14 : -0.05) + ((song.year || 2015) - 2000) / 180
        : (pop >= 12 && pop <= 74 ? 0.12 : 0);
      return {
        ...song,
        match: Math.round(scoreSong(song, target) * 100),
        gemScore: scoreSong(song, target) + popBonus
      };
    })
    .sort((a, b) => b.gemScore - a.gemScore);

  const uniqueTop = [];
  const seenTitles = new Set();
  for (const item of scored) {
    const key = normalizeTitleKey(item.trackName) || item.trackId;
    if (seenTitles.has(key)) continue;
    seenTitles.add(key);
    uniqueTop.push(item);
    if (uniqueTop.length >= 160) break;
  }

  // Shuffle top pool thoroughly for fresh zero-repeat discoveries
  for (let i = uniqueTop.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [uniqueTop[i], uniqueTop[j]] = [uniqueTop[j], uniqueTop[i]];
  }

  // Pick up to limit while limiting same primary artist to max 1 per batch for maximum variety
  const chosen = [];
  const artistCount = new Map();
  for (const item of uniqueTop) {
    const artist = item.artistName.split(',')[0].trim().toLowerCase();
    if ((artistCount.get(artist) || 0) >= 1) continue;
    artistCount.set(artist, 1);
    chosen.push(item);
    if (chosen.length >= limit) break;
  }
  if (chosen.length < limit) {
    for (const item of uniqueTop) {
      if (chosen.some(c => c.trackId === item.trackId)) continue;
      chosen.push(item);
      if (chosen.length >= limit) break;
    }
  }
  return chosen;
}
