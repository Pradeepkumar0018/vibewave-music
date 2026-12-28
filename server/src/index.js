import 'dotenv/config';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import express from 'express';
import cors from 'cors';
import multer from 'multer';
import mongoose from 'mongoose';
import FavoriteSession from './models/FavoriteSession.js';
import { buildJourney, getBlindGems, getCatalog, getCatalogByIds, getCatalogMeta, recommend } from './services/catalog.js';
import { resolvePreview, searchGlobalSongs } from './services/globalMusic.js';
import { loadModel, predictEmotion } from './services/emotionModel.js';

const app = express(), port = Number(process.env.PORT) || 4000;
app.use(cors({ origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173' }));
app.use(express.json({ limit: '1mb' }));
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } });
const memoryFavorites = new Map();
const favoritesSecret = process.env.FAVORITES_SESSION_SECRET || process.env.MONGODB_URI || (process.env.VERCEL ? '' : randomBytes(32).toString('hex'));

function getFavoritesSession(req, res) {
  if (!favoritesSecret) return null;
  const cookies = Object.fromEntries((req.headers.cookie || '').split(';').map(cookie => {
    const separator = cookie.indexOf('=');
    return separator < 0 ? ['', ''] : [cookie.slice(0, separator).trim(), cookie.slice(separator + 1).trim()];
  }).filter(([name]) => name));
  const [sessionId, signature] = (cookies.vibewave_session || '').split('.');
  if (sessionId && signature && /^[a-f0-9]{64}$/.test(sessionId)) {
    const expected = createHmac('sha256', favoritesSecret).update(sessionId).digest();
    let supplied;
    try { supplied = Buffer.from(signature, 'base64url'); } catch { supplied = Buffer.alloc(0); }
    if (supplied.length === expected.length && timingSafeEqual(supplied, expected)) return sessionId;
  }
  const id = randomBytes(32).toString('hex');
  const signed = createHmac('sha256', favoritesSecret).update(id).digest('base64url');
  const secure = process.env.VERCEL || process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.append('Set-Cookie', `vibewave_session=${id}.${signed}; HttpOnly; SameSite=Lax; Path=/; Max-Age=2592000${secure}`);
  return id;
}

app.get('/api/health', async (_req, res) => {
  const model = await loadModel();
  const meta = await getCatalogMeta();
  res.json({
    ok: true,
    database: mongoose.connection.readyState === 1 ? 'connected' : 'local-catalog',
    catalog: { totalTracks: meta.totalTracks, languages: meta.languages.length },
    model: {
      ready: Boolean(model?.samples?.length),
      version: model?.version || 1,
      samples: model?.samples?.length || 0,
      features: model?.featureCount || model?.samples?.[0]?.features?.length || 5,
      metrics: model?.metrics || null
    }
  });
});

app.get('/api/meta', async (_req, res, next) => {
  try { res.json(await getCatalogMeta()); }
  catch (error) { next(error); }
});

app.get('/api/songs', async (req, res, next) => {
  try {
    const catalog = await getCatalog(), language = (req.query.language || '').toLowerCase();
    res.json(catalog.filter(song => !language || language === 'all' || song.language.toLowerCase() === language).slice(0, 50));
  } catch (error) { next(error); }
});

app.get('/api/recommendations', async (req, res, next) => {
  try {
    const songs = await recommend(req.query);
    res.json({
      mood: req.query.mood || 'Happy',
      blendMood: req.query.blendMood || '',
      language: req.query.language || 'Tamil',
      vibe: req.query.vibe || 'all',
      songs
    });
  } catch (error) { next(error); }
});

app.get('/api/journey', async (req, res, next) => {
  try {
    const journey = await buildJourney({
      fromMood: req.query.from || 'sad',
      toMood: req.query.to || 'happy',
      steps: req.query.steps || 6,
      language: req.query.language || 'Tamil',
      vibe: req.query.vibe || 'all',
      era: req.query.era || 'all',
      bpm: req.query.bpm || 0,
      seed: req.query.seed || ''
    });
    res.json(journey);
  } catch (error) { next(error); }
});

app.get('/api/gems', async (req, res, next) => {
  try {
    const songs = await getBlindGems({
      mood: req.query.mood || 'happy',
      language: req.query.language || 'All',
      vibe: req.query.vibe || 'all',
      era: req.query.era || 'genz',
      exclude: req.query.exclude || '',
      excludeTitles: req.query.excludeTitles || '',
      count: req.query.count || 6
    });
    res.json({ songs });
  } catch (error) { next(error); }
});

app.get('/api/global/search', async (req, res) => {
  try {
    const songs = await searchGlobalSongs({
      q: req.query.q || '',
      country: req.query.country || 'IN',
      limit: req.query.limit || 20
    });
    res.json({ songs, source: 'itunes-public' });
  } catch (error) {
    console.warn('Global search unavailable:', error.message);
    res.status(502).json({ error: 'Global live search is temporarily unreachable. Try catalog discovery meanwhile.', songs: [] });
  }
});

app.get('/api/preview', async (req, res) => {
  try {
    const preview = await resolvePreview({
      trackName: req.query.title || '',
      artistName: req.query.artist || '',
      country: req.query.country || 'IN'
    });
    res.json(preview);
  } catch {
    res.json({ previewUrl: '', artworkUrl: '', appleUrl: '' });
  }
});

app.post('/api/tracks/resolve', async (req, res, next) => {
  try {
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.slice(0, 20) : [];
    const songs = await getCatalogByIds(ids);
    res.json({ songs });
  } catch (error) { next(error); }
});

app.post('/api/emotion/analyze', upload.single('audio'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Choose or record a voice sample first.' });
  try {
    const result = await predictEmotion(req.file.buffer);
    res.json({
      ...result,
      songs: await recommend({ mood: result.emotion, language: req.body.language || 'Tamil' })
    });
  } catch (error) { res.status(400).json({ error: error.message }); }
});

app.get('/api/favorites', async (req, res, next) => {
  try {
    const sessionId = getFavoritesSession(req, res);
    if (!sessionId) return res.status(503).json({ error: 'Favorites need FAVORITES_SESSION_SECRET or MONGODB_URI to sign the browser session.' });
    if (mongoose.connection.readyState === 1) {
      const session = await FavoriteSession.findOne({ sessionId }).lean();
      return res.json(session?.favorites || []);
    }
    return res.json(memoryFavorites.get(sessionId) || []);
  } catch (error) { next(error); }
});

app.post('/api/favorites', async (req, res, next) => {
  try {
    const sessionId = getFavoritesSession(req, res);
    if (!sessionId) return res.status(503).json({ error: 'Favorites need FAVORITES_SESSION_SECRET or MONGODB_URI to sign the browser session.' });
    const { song } = req.body;
    if (!song?.trackId) return res.status(400).json({ error: 'A song with a track ID is required.' });
    if (mongoose.connection.readyState === 1) {
      const session = await FavoriteSession.findOneAndUpdate({ sessionId }, { $addToSet: { favorites: song } }, { upsert: true, new: true, setDefaultsOnInsert: true });
      return res.json(session.favorites);
    }
    const favorites = memoryFavorites.get(sessionId) || [];
    if (!favorites.some(item => item.trackId === song.trackId)) favorites.push(song);
    memoryFavorites.set(sessionId, favorites); res.json(favorites);
  } catch (error) { next(error); }
});

app.delete('/api/favorites/:trackId', async (req, res, next) => {
  try {
    const sessionId = getFavoritesSession(req, res);
    if (!sessionId) return res.status(503).json({ error: 'Favorites need FAVORITES_SESSION_SECRET or MONGODB_URI to sign the browser session.' });
    if (mongoose.connection.readyState === 1) {
      const session = await FavoriteSession.findOneAndUpdate({ sessionId }, { $pull: { favorites: { trackId: req.params.trackId } } }, { new: true });
      return res.json(session?.favorites || []);
    }
    const favorites = (memoryFavorites.get(sessionId) || []).filter(item => item.trackId !== req.params.trackId);
    memoryFavorites.set(sessionId, favorites); res.json(favorites);
  } catch (error) { next(error); }
});

app.use((error, _req, res, _next) => {
  console.error(error.message);
  res.status(error.status || 500).json({ error: error.status === 413 ? 'The recording is too large. Choose one under 20 MB.' : 'The music service could not complete that request.' });
});

if (process.env.MONGODB_URI) mongoose.connect(process.env.MONGODB_URI).then(() => console.log('MongoDB connected')).catch(error => console.warn(`MongoDB is unavailable; using local catalog and session favorites (${error.message})`));
if (!process.env.VERCEL) app.listen(port, () => console.log(`VibeWave Music API listening on http://localhost:${port}`));

export default app;
