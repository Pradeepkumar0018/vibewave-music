import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity, AudioLines, CloudRain, Compass, Disc3, Download, ExternalLink,
  Gem, Globe, Heart, Link2, Mic, Music2, Pause, Play, Radio, RefreshCw,
  Search, Share2, SkipBack, SkipForward, SlidersHorizontal, Sparkles,
  Upload, Volume2, VolumeX, X
} from 'lucide-react';
import {
  JOURNEY_PRESETS, MOODS, TRANSLATIONS, VIBE_OPTIONS, WORLD_QUICK_SEARCHES,
  moodColor, moodLabel, vibeLabel
} from './i18n.js';
import { AmbientEngine, recordVoiceWav } from './audioTools.js';
import { decodeShareHash, downloadJourneyPoster, downloadRoastPoster, encodeShareHash } from './posterCanvas.js';
import { getMemeRoast } from './memeData.js';

function readLocalFavorites() {
  try {
    const saved = JSON.parse(localStorage.getItem('vibewave-favorites') || '[]');
    return Array.isArray(saved) ? saved : [];
  } catch { return []; }
}

function saveLocalFavorites(songs) {
  try { localStorage.setItem('vibewave-favorites', JSON.stringify(songs)); } catch { /* ignore */ }
}

function readUiLang() {
  try { return localStorage.getItem('vibewave-lang') === 'ta' ? 'ta' : 'en'; } catch { return 'en'; }
}

function formatTime(sec) {
  if (!Number.isFinite(sec) || sec <= 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

function JourneyArcSvg({ songs, fromMood, toMood, activeId, onSelect }) {
  if (!songs?.length) return null;
  const W = 760;
  const H = 190;
  const padX = 52;
  const padY = 26;
  const innerW = W - padX * 2;
  const innerH = H - padY * 2 - 18;
  const c1 = moodColor(fromMood);
  const c2 = moodColor(toMood);

  const pts = songs.map((song, idx) => ({
    x: padX + (songs.length === 1 ? innerW / 2 : (idx / (songs.length - 1)) * innerW),
    y: padY + (1 - Math.max(0.08, Math.min(0.96, song.valence ?? 0.5))) * innerH,
    ey: padY + (1 - Math.max(0.08, Math.min(0.96, song.energy ?? 0.5))) * innerH,
    song
  }));

  const curvePath = (list, key = 'y') => list.reduce((acc, p, i) => {
    if (i === 0) return `M ${p.x} ${p[key]}`;
    const prev = list[i - 1];
    const mid = (prev.x + p.x) / 2;
    return `${acc} C ${mid} ${prev[key]}, ${mid} ${p[key]}, ${p.x} ${p[key]}`;
  }, '');

  const mainD = curvePath(pts, 'y');
  const energyD = curvePath(pts, 'ey');
  const areaD = `${mainD} L ${pts[pts.length - 1].x} ${H - 22} L ${pts[0].x} ${H - 22} Z`;

  return (
    <div className="arc-card">
      <svg viewBox={`0 0 ${W} ${H}`} className="arc-svg" role="img" aria-label="Emotional journey curve">
        <defs>
          <linearGradient id="vwArcLine" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor={c1} />
            <stop offset="100%" stopColor={c2} />
          </linearGradient>
          <linearGradient id="vwArcFill" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor={c1} stopOpacity="0.22" />
            <stop offset="100%" stopColor={c2} stopOpacity="0.16" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map(ratio => (
          <line key={ratio} x1={padX} x2={W - padX} y1={padY + ratio * innerH} y2={padY + ratio * innerH} stroke="#ffffff0d" strokeDasharray="4 6" />
        ))}
        <path d={areaD} fill="url(#vwArcFill)" />
        <path d={energyD} fill="none" stroke="#ffffff33" strokeWidth="2" strokeDasharray="5 5" />
        <path d={mainD} fill="none" stroke="url(#vwArcLine)" strokeWidth="4" strokeLinecap="round" />
        {pts.map((p, idx) => {
          const isActive = activeId === p.song.trackId;
          const dotColor = idx === 0 ? c1 : idx === pts.length - 1 ? c2 : '#f0eaf4';
          return (
            <g key={p.song.trackId} className="arc-node" onClick={() => onSelect(p.song)}>
              {isActive && <circle cx={p.x} cy={p.y} r="16" fill={dotColor} opacity="0.22" />}
              <circle cx={p.x} cy={p.y} r={isActive ? 9 : 6.5} fill={dotColor} stroke="#141317" strokeWidth="2.5" />
              <text x={p.x} y={H - 5} textAnchor="middle" fill="#a8a0af" fontSize="11" fontFamily="Manrope, sans-serif">
                {String(idx + 1).padStart(2, '0')}{p.song.tempo ? ` · ${p.song.tempo}` : ''}
              </text>
              <title>{`${idx + 1}. ${p.song.trackName} — ${p.song.artistName}`}</title>
            </g>
          );
        })}
      </svg>
      <div className="arc-legend">
        <span><i className="legend-line solid" style={{ background: `linear-gradient(90deg, ${c1}, ${c2})` }}></i>Mood / Valence</span>
        <span><i className="legend-line dashed"></i>Energy</span>
        <span className="legend-bpm">Numbers = Step · BPM</span>
      </div>
    </div>
  );
}

export default function App() {
  const [uiLang, setUiLang] = useState(readUiLang);
  const t = TRANSLATIONS[uiLang] || TRANSLATIONS.en;

  const [view, setView] = useState('discover');
  const [api, setApi] = useState(false);
  const [model, setModel] = useState(null);
  const [meta, setMeta] = useState({ totalTracks: 62317, languages: [] });

  // Discover state
  const [mood, setMood] = useState('Happy');
  const [blendMood, setBlendMood] = useState('');
  const [blendWeight, setBlendWeight] = useState(0.35);
  const [language, setLanguage] = useState('Tamil');
  const [vibe, setVibe] = useState('all');
  const [era, setEra] = useState('all');
  const [query, setQuery] = useState('');
  const [songs, setSongs] = useState([]);

  // Journey state
  const [fromMood, setFromMood] = useState('Sad');
  const [toMood, setToMood] = useState('Happy');
  const [journeySteps, setJourneySteps] = useState(6);
  const [journeyData, setJourneyData] = useState(null);
  const [sharedBanner, setSharedBanner] = useState(false);

  // World Live Search state
  const [worldQuery, setWorldQuery] = useState('');
  const [worldCountry, setWorldCountry] = useState('IN');
  const [worldSongs, setWorldSongs] = useState([]);
  const [worldBusy, setWorldBusy] = useState(false);

  // Blind Gems state (persists seen IDs + titles in localStorage so songs don't repeat even after refresh!)
  const [gems, setGems] = useState([]);
  const [gemsEra, setGemsEra] = useState('genz');
  const [seenCount, setSeenCount] = useState(() => {
    try { return (JSON.parse(localStorage.getItem('vibewave-seen-gems') || '[]')).length; } catch { return 0; }
  });
  const [flippedIds, setFlippedIds] = useState(() => new Set());
  const seenGemIdsRef = useRef((() => {
    try { return new Set(JSON.parse(localStorage.getItem('vibewave-seen-gems') || '[]')); } catch { return new Set(); }
  })());
  const seenGemTitlesRef = useRef((() => {
    try { return new Set(JSON.parse(localStorage.getItem('vibewave-seen-gem-titles') || '[]')); } catch { return new Set(); }
  })());

  // Gen-Z Meme Roast state
  const [roastMode, setRoastMode] = useState('savage');
  const [roastVariant, setRoastVariant] = useState(0);

  // Voice & BPM state
  const [recording, setRecording] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [voiceResult, setVoiceResult] = useState(null);
  const [tapTimes, setTapTimes] = useState([]);
  const [targetBpm, setTargetBpm] = useState(0);

  // Favorites state
  const [favorites, setFavorites] = useState(readLocalFavorites);
  const [favoritesApi, setFavoritesApi] = useState('checking');

  // Audio player state
  const [currentTrack, setCurrentTrack] = useState(null);
  const [activeQueue, setActiveQueue] = useState([]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [loadingPreviewId, setLoadingPreviewId] = useState(null);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [autoDj, setAutoDj] = useState(true);
  const previewCacheRef = useRef(new Map());

  // Ambient Soundscape state
  const [ambientOpen, setAmbientOpen] = useState(false);
  const [ambientLevels, setAmbientLevels] = useState({ rain: 0, vinyl: 0, ocean: 0, drone: 0 });
  const ambientRef = useRef(null);

  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const fileRef = useRef(null);
  const audioRef = useRef(null);
  const favoritesLoadStarted = useRef(false);
  const recordAbortRef = useRef(null);
  const lastDiscoverKeyRef = useRef('');

  const toggleUiLang = () => {
    const next = uiLang === 'en' ? 'ta' : 'en';
    setUiLang(next);
    try { localStorage.setItem('vibewave-lang', next); } catch { /* ignore */ }
  };

  const languageOptions = useMemo(() => {
    const list = meta?.languages?.length
      ? meta.languages
      : [
        { name: 'Tamil', count: 12681 },
        { name: 'English', count: 23392 },
        { name: 'Korean', count: 6893 },
        { name: 'Hindi', count: 5740 },
        { name: 'Telugu', count: 324 },
        { name: 'Malayalam', count: 282 },
        { name: 'Global', count: 13005 }
      ];
    return [{ name: 'All', count: meta?.totalTracks || 62317 }, ...list];
  }, [meta]);

  const activePrimaryColor = view === 'journey' ? moodColor(fromMood) : moodColor(mood);
  const activeSecondaryColor = view === 'journey' ? moodColor(toMood) : moodColor(blendMood || mood);

  const flash = useCallback((text) => {
    setMessage(text);
  }, []);

  // Load Recommendations
  const loadSongs = useCallback(async (opts = {}) => {
    const selectedMood = opts.mood ?? mood;
    const selectedBlend = opts.blendMood ?? blendMood;
    const selectedWeight = opts.blendWeight ?? blendWeight;
    const selectedLang = opts.language ?? language;
    const selectedVibe = opts.vibe ?? vibe;
    const selectedEra = opts.era ?? era;
    const selectedQ = opts.q ?? query;
    const selectedBpm = opts.bpm ?? targetBpm;

    setBusy(true);
    try {
      const params = new URLSearchParams({
        mood: selectedMood,
        language: selectedLang,
        vibe: selectedVibe,
        era: selectedEra,
        q: selectedQ,
        limit: '16'
      });
      if (selectedBlend) {
        params.set('blendMood', selectedBlend);
        params.set('blendWeight', String(selectedWeight));
      }
      if (selectedBpm > 0) params.set('bpm', String(selectedBpm));
      const res = await fetch(`/api/recommendations?${params}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not load songs');
      setSongs(data.songs || []);
      lastDiscoverKeyRef.current = `${selectedMood}|${selectedBlend}|${selectedWeight}|${selectedLang}|${selectedVibe}|${selectedEra}|${selectedQ}|${selectedBpm}`;
      if (!data.songs?.length) flash(t.emptySongs);
    } catch {
      flash('Start the project with npm run dev to connect to the music service.');
    } finally {
      setBusy(false);
    }
  }, [mood, blendMood, blendWeight, language, vibe, era, query, targetBpm, flash, t.emptySongs]);

  // Load Mood Journey
  const loadJourney = useCallback(async (opts = {}) => {
    const from = opts.fromMood ?? fromMood;
    const to = opts.toMood ?? toMood;
    const steps = opts.steps ?? journeySteps;
    const selectedLang = opts.language ?? language;
    const selectedVibe = opts.vibe ?? vibe;
    const seed = opts.seed ?? '';
    const selectedBpm = opts.bpm ?? targetBpm;

    setBusy(true);
    try {
      const params = new URLSearchParams({
        from,
        to,
        steps: String(steps),
        language: selectedLang,
        vibe: selectedVibe
      });
      if (seed) params.set('seed', seed);
      if (selectedBpm > 0) params.set('bpm', String(selectedBpm));
      const res = await fetch(`/api/journey?${params}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not build journey');
      setJourneyData(data);
    } catch {
      flash('Could not build your Mood Journey right now.');
    } finally {
      setBusy(false);
    }
  }, [fromMood, toMood, journeySteps, language, vibe, targetBpm, flash]);

  // Load Blind Gems (era-aware + zero repeats across clicks AND refreshes by ID + title!)
  const loadGems = useCallback(async (opts = {}) => {
    const selectedMood = opts.mood ?? mood;
    const selectedLang = opts.language ?? language;
    const selectedVibe = opts.vibe ?? vibe;
    const selectedEra = opts.era ?? gemsEra;
    const resetSeen = Boolean(opts.resetSeen);
    if (resetSeen) {
      seenGemIdsRef.current.clear();
      seenGemTitlesRef.current.clear();
      setSeenCount(0);
      try {
        localStorage.removeItem('vibewave-seen-gems');
        localStorage.removeItem('vibewave-seen-gem-titles');
      } catch { /* ignore */ }
    }
    setBusy(true);
    setFlippedIds(new Set());
    try {
      const excludeList = [...seenGemIdsRef.current].slice(-180).join(',');
      const excludeTitleList = [...seenGemTitlesRef.current].slice(-120).join('|');
      const params = new URLSearchParams({
        mood: selectedMood,
        language: selectedLang,
        vibe: selectedVibe,
        era: selectedEra,
        count: '6'
      });
      if (excludeList) params.set('exclude', excludeList);
      if (excludeTitleList) params.set('excludeTitles', excludeTitleList);
      const res = await fetch(`/api/gems?${params}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not load gems');
      const incoming = data.songs || [];
      for (const s of incoming) {
        seenGemIdsRef.current.add(s.trackId);
        const normT = String(s.trackName || '').toLowerCase().replace(/\(from.*?\)|\[from.*?\]|\(.*?version.*?\)|-.*?(from|remix|version).*$/gi, '').replace(/[^a-z0-9]+/g, ' ').trim();
        if (normT) seenGemTitlesRef.current.add(normT);
      }
      setSeenCount(seenGemIdsRef.current.size);
      try {
        localStorage.setItem('vibewave-seen-gems', JSON.stringify([...seenGemIdsRef.current].slice(-250)));
        localStorage.setItem('vibewave-seen-gem-titles', JSON.stringify([...seenGemTitlesRef.current].slice(-200)));
      } catch { /* ignore */ }
      setGems(incoming);
    } catch {
      flash('Could not load Blind Gems right now.');
    } finally {
      setBusy(false);
    }
  }, [mood, language, vibe, gemsEra, flash]);

  const activeRoast = useMemo(
    () => getMemeRoast({ mood, language: language === 'All' ? (uiLang === 'ta' ? 'Tamil' : 'English') : language, mode: roastMode, variant: roastVariant }),
    [mood, language, uiLang, roastMode, roastVariant]
  );

  // World Live Search
  const runWorldSearch = useCallback(async (term = worldQuery, country = worldCountry) => {
    const clean = term.trim();
    if (!clean) { flash(t.searchEmpty); return; }
    setWorldQuery(clean);
    setWorldBusy(true);
    setMessage('');
    try {
      const params = new URLSearchParams({ q: clean, country, limit: '20' });
      const res = await fetch(`/api/global/search?${params}`);
      const data = await res.json();
      setWorldSongs(data.songs || []);
      if (!data.songs?.length) flash(data.error || t.emptySongs);
    } catch {
      flash('Global live search is temporarily unavailable.');
    } finally {
      setWorldBusy(false);
    }
  }, [worldQuery, worldCountry, flash, t.searchEmpty, t.emptySongs]);

  // Startup initialization + Share Capsule detection
  useEffect(() => {
    fetch('/api/health').then(r => r.json()).then(d => { setApi(true); setModel(d.model); }).catch(() => setApi(false));
    fetch('/api/meta').then(r => r.json()).then(d => { if (d?.totalTracks) setMeta(d); }).catch(() => {});

    const shared = decodeShareHash();
    if (shared?.type === 'journey' && shared.ids?.length) {
      setFromMood(shared.from || 'Sad');
      setToMood(shared.to || 'Happy');
      if (shared.lang) setLanguage(shared.lang);
      if (shared.vibe) setVibe(shared.vibe);
      setView('journey');
      setSharedBanner(true);
      fetch('/api/tracks/resolve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: shared.ids })
      })
        .then(r => r.json())
        .then(data => {
          if (data?.songs?.length) {
            setJourneyData({
              fromMood: shared.from || 'Sad',
              toMood: shared.to || 'Happy',
              language: shared.lang || 'Tamil',
              vibe: shared.vibe || 'all',
              steps: data.songs.length,
              avgSmoothness: shared.smooth || 94,
              songs: data.songs
            });
          } else {
            loadJourney({ fromMood: shared.from || 'Sad', toMood: shared.to || 'Happy', language: shared.lang || 'Tamil' });
          }
        })
        .catch(() => loadJourney());
    } else if (shared?.type === 'favorites' && shared.ids?.length) {
      setView('favorites');
      fetch('/api/tracks/resolve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: shared.ids })
      })
        .then(r => r.json())
        .then(data => {
          if (data?.songs?.length) {
            const existingIds = new Set(readLocalFavorites().map(s => s.trackId));
            const merged = [...readLocalFavorites(), ...data.songs.filter(s => !existingIds.has(s.trackId))];
            setFavorites(merged);
            saveLocalFavorites(merged);
            flash('Loaded shared favorites onto this device!');
          }
        }).catch(() => {});
    }

    loadSongs({ mood: 'Happy', language: 'Tamil', vibe: 'all', era: 'all', q: '' });

    if (!favoritesLoadStarted.current) {
      favoritesLoadStarted.current = true;
      fetch('/api/favorites').then(async res => {
        if (!res.ok) throw new Error('Favorites API unavailable');
        return res.json();
      }).then(async remoteFavorites => {
        const localFavorites = readLocalFavorites();
        const remoteIds = new Set(remoteFavorites.map(song => song.trackId));
        const merged = [...remoteFavorites, ...localFavorites.filter(song => !remoteIds.has(song.trackId))];
        setFavorites(merged);
        saveLocalFavorites(merged);
        setFavoritesApi('available');
        for (const song of localFavorites.filter(item => !remoteIds.has(item.trackId))) {
          await fetch('/api/favorites', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ song }) });
        }
      }).catch(() => setFavoritesApi('device'));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Load tab data lazily & keep Discover synced when shared filters change
  useEffect(() => {
    if (view === 'discover') {
      const currentKey = `${mood}|${blendMood}|${blendWeight}|${language}|${vibe}|${era}|${query}|${targetBpm}`;
      if (lastDiscoverKeyRef.current && lastDiscoverKeyRef.current !== currentKey) {
        loadSongs();
      }
    }
    if (view === 'journey' && !journeyData) loadJourney();
    if (view === 'gems' && !gems.length) loadGems();
    if (view === 'world' && !worldSongs.length) runWorldSearch('Anirudh Tamil', worldCountry);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view]);

  // Ambient engine lifecycle
  function updateAmbient(type, val) {
    if (!ambientRef.current) ambientRef.current = new AmbientEngine();
    ambientRef.current.setLevel(type, val);
    setAmbientLevels(prev => ({ ...prev, [type]: val }));
  }

  function stopAmbient() {
    ambientRef.current?.stopAll();
    setAmbientLevels({ rain: 0, vinyl: 0, ocean: 0, drone: 0 });
  }

  const ambientActive = Object.values(ambientLevels).some(v => v > 0);

  // Favorites toggle
  async function toggleFavorite(song) {
    const isSaved = favorites.some(item => item.trackId === song.trackId);
    const next = isSaved ? favorites.filter(item => item.trackId !== song.trackId) : [song, ...favorites];
    setFavorites(next);
    saveLocalFavorites(next);
    if (favoritesApi !== 'available') return;
    try {
      const res = isSaved
        ? await fetch(`/api/favorites/${encodeURIComponent(song.trackId)}`, { method: 'DELETE' })
        : await fetch('/api/favorites', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ song }) });
      if (!res.ok) setFavoritesApi('device');
    } catch { setFavoritesApi('device'); }
  }

  // Play track with on-demand 30s preview resolution!
  async function playSong(song, queueList = []) {
    if (!song) return;
    if (currentTrack?.trackId === song.trackId && isPlaying) {
      audioRef.current?.pause();
      setIsPlaying(false);
      return;
    }
    if (currentTrack?.trackId === song.trackId && audioRef.current?.src) {
      audioRef.current.play().then(() => setIsPlaying(true)).catch(() => {});
      return;
    }
    if (queueList.length) setActiveQueue(queueList);

    let playableUrl = song.previewUrl || previewCacheRef.current.get(song.trackId)?.previewUrl || '';
    let resolvedArt = song.artworkUrl || previewCacheRef.current.get(song.trackId)?.artworkUrl || '';

    if (!playableUrl) {
      setLoadingPreviewId(song.trackId);
      setMessage(t.loadingPreview);
      try {
        const params = new URLSearchParams({ title: song.trackName, artist: song.artistName, country: worldCountry });
        const res = await fetch(`/api/preview?${params}`);
        const data = await res.json();
        if (data?.previewUrl) {
          playableUrl = data.previewUrl;
          resolvedArt = resolvedArt || data.artworkUrl || '';
          previewCacheRef.current.set(song.trackId, data);
        }
      } catch { /* fall through */ } finally {
        setLoadingPreviewId(null);
      }
    }

    const enriched = { ...song, previewUrl: playableUrl, artworkUrl: resolvedArt };
    setCurrentTrack(enriched);
    setProgress(0);
    setDuration(0);

    if (!playableUrl) {
      setIsPlaying(false);
      flash(t.previewUnavailable);
      if (song.trackUrl) window.open(song.trackUrl, '_blank', 'noopener,noreferrer');
      return;
    }

    setMessage('');
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = playableUrl;
      audioRef.current.load();
      audioRef.current.play()
        .then(() => setIsPlaying(true))
        .catch(() => {
          setIsPlaying(false);
          flash(t.previewUnavailable);
        });
    }
  }

  function stepQueue(dir = 1) {
    if (!activeQueue.length || !currentTrack) return;
    const idx = activeQueue.findIndex(item => item.trackId === currentTrack.trackId);
    if (idx < 0) return;
    const nextIdx = (idx + dir + activeQueue.length) % activeQueue.length;
    playSong(activeQueue[nextIdx], activeQueue);
  }

  // Analyze uploaded or recorded WAV
  async function analyzeWav(fileOrBlob) {
    if (!fileOrBlob) return;
    setBusy(true);
    setMessage('Listening to your voice blend…');
    const body = new FormData();
    body.append('audio', fileOrBlob, 'voice.wav');
    body.append('language', language);
    try {
      const res = await fetch('/api/emotion/analyze', { method: 'POST', body });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Voice analysis failed');
      setVoiceResult(data);
      setMood(data.emotion);
      if (data.secondaryEmotion && data.secondaryConfidence >= 20) {
        setBlendMood(data.secondaryEmotion);
        setBlendWeight(Math.min(0.45, Math.max(0.2, data.secondaryConfidence / 100)));
      }
      setFromMood(data.emotion);
      await loadSongs({
        mood: data.emotion,
        blendMood: data.secondaryEmotion && data.secondaryConfidence >= 20 ? data.secondaryEmotion : '',
        blendWeight: data.secondaryConfidence / 100
      });
      setMessage('');
    } catch (err) {
      flash(err.message || 'Could not analyze that voice sample.');
    } finally {
      setBusy(false);
    }
  }

  // Live 4-second mic recording
  async function handleLiveRecord() {
    if (recording) {
      recordAbortRef.current?.abort();
      return;
    }
    const controller = new AbortController();
    recordAbortRef.current = controller;
    setRecording(true);
    setMicLevel(0);
    setMessage('');
    try {
      const wavBlob = await recordVoiceWav({
        durationMs: 4000,
        onLevel: level => setMicLevel(level),
        signal: controller.signal
      });
      setRecording(false);
      setMicLevel(0);
      await analyzeWav(wavBlob);
    } catch (err) {
      setRecording(false);
      setMicLevel(0);
      if (err?.code === 'UNSUPPORTED') flash(t.micUnsupported);
      else if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') flash(t.micDenied);
      else flash(err?.message || t.micDenied);
    }
  }

  // Tap Your Beat BPM detector
  function handleTapBpm() {
    const now = performance.now();
    const recent = [...tapTimes, now].filter(ts => now - ts < 2800).slice(-8);
    setTapTimes(recent);
    if (recent.length >= 3) {
      const intervals = [];
      for (let i = 1; i < recent.length; i++) intervals.push(recent[i] - recent[i - 1]);
      const avg = intervals.reduce((a, b) => a + b, 0) / intervals.length;
      const bpm = Math.round(Math.max(55, Math.min(200, 60000 / avg)));
      setTargetBpm(bpm);
      if (view === 'discover') loadSongs({ bpm });
      else if (view === 'journey') loadJourney({ bpm });
    }
  }

  function clearBpm() {
    setTargetBpm(0);
    setTapTimes([]);
    if (view === 'discover') loadSongs({ bpm: 0 });
    else if (view === 'journey') loadJourney({ bpm: 0 });
  }

  // Share Links (Zero Login!)
  async function copyJourneyShare() {
    if (!journeyData?.songs?.length) return;
    const hash = encodeShareHash({
      type: 'journey',
      from: journeyData.fromMood,
      to: journeyData.toMood,
      lang: journeyData.language,
      vibe: journeyData.vibe,
      smooth: journeyData.avgSmoothness,
      ids: journeyData.songs.map(s => s.trackId)
    });
    const url = `${window.location.origin}${window.location.pathname}${hash}`;
    window.history.replaceState(null, '', hash);
    try { await navigator.clipboard.writeText(url); } catch { /* ignore */ }
    flash(t.linkCopied);
  }

  async function copyFavoritesShare() {
    const catalogIds = favorites.filter(s => s.trackId && !s.trackId.startsWith('it_')).map(s => s.trackId).slice(0, 20);
    if (!catalogIds.length) return;
    const hash = encodeShareHash({ type: 'favorites', ids: catalogIds });
    const url = `${window.location.origin}${window.location.pathname}${hash}`;
    try { await navigator.clipboard.writeText(url); } catch { /* ignore */ }
    flash(t.linkCopied);
  }

  function handleDownloadPoster() {
    if (!journeyData?.songs?.length) return;
    downloadJourneyPoster({
      fromMood: journeyData.fromMood,
      toMood: journeyData.toMood,
      language: journeyData.language,
      songs: journeyData.songs,
      avgSmoothness: journeyData.avgSmoothness,
      uiLang
    });
    flash(t.posterSaved);
  }

  function applyPreset(preset) {
    setFromMood(preset.from);
    setToMood(preset.to);
    setVibe(preset.vibe);
    setSharedBanner(false);
    setView('journey');
    loadJourney({ fromMood: preset.from, toMood: preset.to, vibe: preset.vibe, seed: String(Date.now()) });
  }

  function renderSongRow(song, index, list, options = {}) {
    const isFav = favorites.some(item => item.trackId === song.trackId);
    const isCurrent = currentTrack?.trackId === song.trackId;
    const isLoadingPrev = loadingPreviewId === song.trackId;
    return (
      <article className={`song-row ${isCurrent ? 'playing-now' : ''}`} key={`${song.trackId}-${index}`}>
        <span className="song-index">{String(index + 1).padStart(2, '0')}</span>
        <div className="cover-wrap">
          {song.artworkUrl ? (
            <img src={song.artworkUrl} alt="" loading="lazy" />
          ) : (
            <div className="cover-fallback" style={{ '--cover': moodColor(options.accentMood || mood) }}>
              <Disc3 size={20} />
            </div>
          )}
        </div>
        <button type="button" className="song-title" onClick={() => playSong(song, list)}>
          <strong>{song.trackName}</strong>
          <span>{song.artistName}{song.albumName ? ` · ${song.albumName}` : ''}</span>
          <div className="dna-chips">
            {song.language && <span className="chip lang">{song.language}</span>}
            {song.vibe && <span className="chip vibe">{vibeLabel(song.vibe, uiLang)}</span>}
            {song.tempo > 0 && <span className="chip">{song.tempo} BPM</span>}
            {song.mode && <span className="chip subtle">{song.mode === 'Major' ? t.modeMajor : song.mode === 'Minor' ? t.modeMinor : song.mode}</span>}
            {song.year && <span className="chip subtle">{song.year}</span>}
            {options.showTransition && index > 0 && song.transitionScore && (
              <span className="chip flow">{song.transitionScore}% {t.flowLabel}</span>
            )}
            {song.previewUrl && <span className="chip live">30s</span>}
          </div>
        </button>
        <div className="row-actions">
          {song.match > 0 && !options.hideMatch && <span className="match-pill">{song.match}%</span>}
          <button
            type="button"
            className={`play-button ${isCurrent && isPlaying ? 'active' : ''}`}
            aria-label={t.playPreview}
            onClick={() => playSong(song, list)}
          >
            {isLoadingPrev ? <span className="mini-spin"></span> : isCurrent && isPlaying ? <Pause size={15} /> : <Play size={15} />}
          </button>
          {song.trackUrl && (
            <a className="ext-button" href={song.trackUrl} target="_blank" rel="noopener noreferrer" title={t.openSpotify} aria-label={t.openSpotify}>
              <ExternalLink size={14} />
            </a>
          )}
          <button
            type="button"
            className={`favorite-button ${isFav ? 'saved' : ''}`}
            aria-label={isFav ? `Remove ${song.trackName}` : `Save ${song.trackName}`}
            aria-pressed={isFav}
            onClick={() => toggleFavorite(song)}
          >
            <Heart size={15} />
          </button>
        </div>
      </article>
    );
  }

  return (
    <div
      className={`app-shell ${uiLang === 'ta' ? 'lang-ta' : ''} ${currentTrack ? 'has-player' : ''}`}
      style={{ '--mood-a': activePrimaryColor, '--mood-b': activeSecondaryColor }}
    >
      <div className="ambient-glow glow-a" aria-hidden="true"></div>
      <div className="ambient-glow glow-b" aria-hidden="true"></div>

      <aside className="sidebar">
        <a className="brand" href="#top" onClick={e => { e.preventDefault(); setView('discover'); }}>
          <span className="brand-mark"><AudioLines size={20} /></span>
          <span>vibewave<span className="brand-light"> {t.brandSub}</span></span>
        </a>
        <div className="side-label">{t.yourSpace}</div>
        <button type="button" className={`nav-item ${view === 'discover' ? 'active' : ''}`} onClick={() => setView('discover')}><Radio size={17} /> {t.navDiscover}</button>
        <button type="button" className={`nav-item ${view === 'journey' ? 'active' : ''}`} onClick={() => setView('journey')}><Compass size={17} /> {t.navJourney} <span className="nav-badge">NEW</span></button>
        <button type="button" className={`nav-item ${view === 'world' ? 'active' : ''}`} onClick={() => setView('world')}><Globe size={17} /> {t.navWorld}</button>
        <button type="button" className={`nav-item ${view === 'gems' ? 'active' : ''}`} onClick={() => setView('gems')}><Gem size={17} /> {t.navGems}</button>
        <div className="side-label library-label">{t.yourLibrary}</div>
        <button type="button" className={`nav-item ${view === 'favorites' ? 'active' : ''}`} onClick={() => setView('favorites')}>
          <Heart size={17} /> {t.navFavorites} <span className="favorite-count">{favorites.length}</span>
        </button>
        <div className="sidebar-note">
          <div className="note-icon"><Sparkles size={18} /></div>
          <strong>{t.sideNoteTitle.split('\n').map((line, i) => <span key={i}>{line}{i === 0 && <br />}</span>)}</strong>
          <p>{t.sideNoteBody}</p>
        </div>
        <div className="side-bottom">
          <span className={`status-dot ${api ? 'online' : ''}`}></span>
          {api ? t.apiOnline : t.apiConnecting}
        </div>
      </aside>

      <main id="top" className="main-content">
        <header className="topbar">
          <div className="breadcrumb">
            <span className="mobile-brand" onClick={() => setView('discover')}><AudioLines size={17} /> vibewave</span>
            <span className="crumb-text">{t.breadcrumbRoot} <span>/</span> <b>{
              view === 'discover' ? t.navDiscover
                : view === 'journey' ? t.navJourney
                  : view === 'world' ? t.navWorld
                    : view === 'gems' ? t.navGems
                      : t.navFavorites
            }</b></span>
          </div>
          <div className="top-actions">
            <span className="zero-pill"><span className="status-dot online"></span>{t.zeroLoginBadge}</span>
            <button type="button" className={`top-btn ${ambientActive ? 'active' : ''}`} onClick={() => setAmbientOpen(o => !o)}>
              <CloudRain size={14} /> <span>{t.atmosphere}</span>
            </button>
            <button type="button" className="lang-toggle" onClick={toggleUiLang} aria-label="Toggle Tamil or English">
              <span className={uiLang === 'en' ? 'on' : ''}>EN</span>
              <span className={uiLang === 'ta' ? 'on' : ''}>தமிழ்</span>
            </button>
          </div>
        </header>

        {ambientOpen && (
          <div className="ambient-popover">
            <div className="ambient-head">
              <div><strong>{t.ambientTitle}</strong><span>{t.ambientDesc}</span></div>
              <button type="button" className="icon-close" onClick={() => setAmbientOpen(false)}><X size={15} /></button>
            </div>
            {[
              ['rain', t.rain, '🌧️'],
              ['vinyl', t.vinyl, '💿'],
              ['ocean', t.ocean, '🌊'],
              ['drone', t.drone, '🌌']
            ].map(([key, label, icon]) => (
              <label key={key} className="ambient-row">
                <span>{icon} {label}</span>
                <input type="range" min="0" max="1" step="0.02" value={ambientLevels[key]} onChange={e => updateAmbient(key, Number(e.target.value))} />
              </label>
            ))}
            <button type="button" className="mute-all-btn" onClick={stopAmbient}><VolumeX size={13} /> {t.stopAll}</button>
          </div>
        )}

        <div className="page-wrap">
          {message && (
            <div className="message-bar">
              <span>{message}</span>
              <button type="button" onClick={() => setMessage('')} aria-label="Dismiss"><X size={14} /></button>
            </div>
          )}

          {/* ==================== DISCOVER VIEW ==================== */}
          {view === 'discover' && (
            <>
              <section className="hero">
                <div className="hero-copy">
                  <span className="eyebrow"><span className="eyebrow-dot"></span> {t.heroEyebrow}</span>
                  <h1>{t.heroTitleTop}<br /><em>{t.heroTitleEm}</em></h1>
                  <p>{t.heroDesc}</p>
                  <div className="hero-ctas">
                    <button type="button" className="primary-cta" onClick={() => setView('journey')}>
                      <Compass size={16} /> {t.heroCta}
                    </button>
                    <button type="button" className="secondary-cta" onClick={() => setView('world')}>
                      <Globe size={15} /> {t.heroCtaAlt}
                    </button>
                  </div>
                </div>
                <div className="hero-art" aria-hidden="true">
                  <div className="orbit orbit-one"></div>
                  <div className="orbit orbit-two"></div>
                  <div className="glow-disc"><div className="disc-center"><AudioLines size={30} /></div></div>
                  <span className="floating-note note-a">♪</span>
                  <span className="floating-note note-b">♫</span>
                </div>
                <div className="hero-stats">
                  <div><strong>{meta.totalTracks.toLocaleString()}+</strong><span>{t.statTracks}</span></div>
                  <i></i>
                  <div><strong>{languageOptions.length - 1}+</strong><span>{t.statLangs}</span></div>
                  <i></i>
                  <div><strong>0</strong><span>{t.statLogin}</span></div>
                </div>
              </section>

              <section className="mood-section">
                <div className="section-head">
                  <div>
                    <span className="eyebrow muted">{t.moodEyebrow}</span>
                    <h2>{t.moodTitle}</h2>
                    <p>{t.moodDesc}</p>
                  </div>
                  <label className="blend-picker">
                    <span>{t.blendLabel}</span>
                    <select value={blendMood} onChange={e => {
                      const next = e.target.value;
                      setBlendMood(next);
                      loadSongs({ blendMood: next });
                    }}>
                      <option value="">{t.blendNone}</option>
                      {MOODS.filter(m => m.name !== mood).map(m => (
                        <option key={m.name} value={m.name}>{m.icon} {moodLabel(m.name, uiLang)}</option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="mood-grid">
                  {MOODS.map(item => (
                    <button
                      type="button"
                      key={item.name}
                      onClick={() => {
                        setMood(item.name);
                        setFromMood(item.name);
                        loadSongs({ mood: item.name, blendMood: blendMood === item.name ? '' : blendMood });
                      }}
                      className={`mood-card ${mood === item.name ? 'selected' : ''}`}
                      style={{ '--mood-color': item.color }}
                    >
                      <span className="mood-emoji">{item.icon}</span>
                      <span className="mood-name">{moodLabel(item.name, uiLang)}</span>
                      {mood === item.name && <span className="selected-check">✓</span>}
                    </button>
                  ))}
                </div>

                {blendMood && (
                  <div className="blend-slider-row">
                    <span>{moodLabel(mood, uiLang)} <b>{Math.round((1 - blendWeight) * 100)}%</b></span>
                    <input
                      type="range" min="0.1" max="0.9" step="0.05" value={blendWeight}
                      onChange={e => setBlendWeight(Number(e.target.value))}
                      onMouseUp={() => loadSongs({ blendWeight })}
                      onTouchEnd={() => loadSongs({ blendWeight })}
                    />
                    <span><b>{Math.round(blendWeight * 100)}%</b> {moodLabel(blendMood, uiLang)}</span>
                  </div>
                )}

                {/* Gen-Z Meme Roast Card */}
                <div className="roast-card" style={{ '--roast-color': moodColor(mood) }}>
                  <div className="roast-top">
                    <div className="roast-badge-row">
                      <span className="roast-badge">{t.roastBadge}</span>
                      <span className="roast-template">{activeRoast.language} · {activeRoast.template}</span>
                    </div>
                    <div className="roast-mode-toggle">
                      <button type="button" className={roastMode === 'friendly' ? 'on' : ''} onClick={() => setRoastMode('friendly')}>😊 {t.roastFriendly}</button>
                      <button type="button" className={roastMode === 'savage' ? 'on' : ''} onClick={() => setRoastMode('savage')}>🔥 {t.roastSavage}</button>
                    </div>
                  </div>
                  <p className="roast-line">{activeRoast.line}</p>
                  <div className="roast-stats">
                    {activeRoast.stats.map(([label, pct]) => (
                      <div key={label} className="roast-stat">
                        <div className="rs-head"><span>{label}</span><b>{pct}%</b></div>
                        <div className="rs-bar"><i style={{ width: `${pct}%` }}></i></div>
                      </div>
                    ))}
                  </div>
                  <div className="roast-actions">
                    <button type="button" className="action-btn" onClick={() => setRoastVariant(v => v + 1)}>
                      <RefreshCw size={13} /> {t.roastAgain}
                    </button>
                    <a className="action-btn yt" href={activeRoast.ytUrl} target="_blank" rel="noopener noreferrer">
                      <Play size={13} /> {t.roastYt}
                    </a>
                    <a className="action-btn ig" href={activeRoast.igUrl} target="_blank" rel="noopener noreferrer">
                      <Sparkles size={13} /> {t.roastIg}
                    </a>
                    <button type="button" className="action-btn accent" onClick={() => downloadRoastPoster({
                      mood,
                      language: activeRoast.language,
                      line: activeRoast.line,
                      template: activeRoast.template,
                      stats: activeRoast.stats,
                      topSong: songs[0],
                      uiLang
                    })}>
                      <Download size={13} /> {t.roastSave}
                    </button>
                  </div>
                </div>

                <div className="studio-grid">
                  {/* Live Voice Studio */}
                  <div className="voice-box">
                    <div className="voice-icon"><Mic size={18} /></div>
                    <div className="voice-text">
                      <strong>{t.voiceTitle}</strong>
                      <span>{t.voiceDesc}</span>
                      {recording && (
                        <div className="mic-bars" aria-hidden="true">
                          {[0.5, 0.9, 1, 0.75, 0.95, 0.6, 0.85, 0.55].map((k, i) => (
                            <i key={i} style={{ height: `${Math.max(5, Math.min(24, micLevel * 28 * k + (i % 2 ? 4 : 1)))}px` }}></i>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="voice-btns">
                      <button type="button" className={`upload-button primary ${recording ? 'rec' : ''}`} disabled={busy} onClick={handleLiveRecord}>
                        <Mic size={14} /> {recording ? t.recordingBtn : t.recordBtn}
                      </button>
                      <input ref={fileRef} type="file" accept="audio/wav,audio/x-wav" hidden onChange={e => analyzeWav(e.target.files?.[0])} />
                      <button type="button" className="upload-button" disabled={busy || recording} onClick={() => fileRef.current?.click()}>
                        <Upload size={14} /> {t.uploadBtn}
                      </button>
                    </div>
                  </div>

                  {/* Tap Your Beat BPM Pad */}
                  <div className="voice-box bpm-box">
                    <div className="voice-icon bpm-icon"><Activity size={18} /></div>
                    <div className="voice-text">
                      <strong>{t.bpmTitle} {targetBpm > 0 && <em className="bpm-live">{targetBpm} BPM</em>}</strong>
                      <span>{targetBpm > 0 ? `${t.bpmActive} ${targetBpm} BPM` : t.bpmDesc}</span>
                    </div>
                    <div className="voice-btns">
                      <button type="button" className="upload-button tap-btn" onClick={handleTapBpm}>{t.bpmTapBtn}</button>
                      {targetBpm > 0 && <button type="button" className="upload-button" onClick={clearBpm}>{t.bpmClear}</button>}
                    </div>
                  </div>
                </div>

                {voiceResult && (
                  <div className="voice-breakdown">
                    <div className="vb-left">
                      <span className="eyebrow muted">
                        {t.voiceEstimate} ({voiceResult.sampleCount} clips{voiceResult.metrics?.top2Accuracy ? ` · Top-2 ${voiceResult.metrics.top2Accuracy}%` : ''})
                      </span>
                      {voiceResult.traits?.length > 0 && (
                        <div className="dna-chips" style={{ marginTop: 6 }}>
                          {voiceResult.traits.map(tr => <span key={tr} className="chip live">{tr}</span>)}
                        </div>
                      )}
                      <div className="vb-bars">
                        {(voiceResult.breakdown || [{ emotion: voiceResult.emotion, percent: voiceResult.confidence }]).map(item => (
                          <div key={item.emotion} className="vb-pill" style={{ '--c': moodColor(item.emotion) }}>
                            <span>{moodLabel(item.emotion, uiLang)}</span>
                            <b>{item.percent}%</b>
                            <i style={{ width: `${item.percent}%` }}></i>
                          </div>
                        ))}
                      </div>
                    </div>
                    <button type="button" className="primary-cta small" onClick={() => {
                      const target = voiceResult.emotion === 'Happy' ? 'Surprised' : 'Happy';
                      setFromMood(voiceResult.emotion);
                      setToMood(target);
                      setView('journey');
                      loadJourney({ fromMood: voiceResult.emotion, toMood: target });
                    }}>
                      {t.turnIntoJourney}
                    </button>
                  </div>
                )}
              </section>

              <section className="music-section">
                <div className="section-head music-head">
                  <div>
                    <span className="eyebrow muted">{t.mixEyebrow}</span>
                    <h2>{t.mixTitlePrefix} {moodLabel(mood, uiLang).toLowerCase()}{blendMood ? ` + ${moodLabel(blendMood, uiLang).toLowerCase()}` : ''} {t.mixTitleSuffix}</h2>
                    <p>{t.mixDesc}</p>
                  </div>
                  <div className="music-controls">
                    <label className="language-select">
                      <span>{t.langLabel}</span>
                      <select value={language} onChange={e => { setLanguage(e.target.value); loadSongs({ language: e.target.value }); }}>
                        {languageOptions.map(item => (
                          <option key={item.name} value={item.name}>
                            {item.name === 'All' ? t.allWorld : item.name} ({item.count.toLocaleString()})
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="language-select">
                      <span>{t.eraLabel}</span>
                      <select value={era} onChange={e => { setEra(e.target.value); loadSongs({ era: e.target.value }); }}>
                        <option value="all">{t.eraAll}</option>
                        <option value="genz">{t.eraGenz}</option>
                        <option value="2010s">{t.era2010s}</option>
                        <option value="90s">{t.era90s}</option>
                        <option value="classic">{t.eraClassic}</option>
                      </select>
                    </label>
                    <form onSubmit={e => { e.preventDefault(); loadSongs({ q: query }); }} className="search-box">
                      <Search size={15} />
                      <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Song or artist..." />
                      <button type="submit" aria-label="Search">↵</button>
                    </form>
                  </div>
                </div>

                <div className="vibe-chips" role="group" aria-label={t.vibeFilterLabel}>
                  {VIBE_OPTIONS.map(opt => (
                    <button
                      type="button"
                      key={opt.key}
                      className={`vibe-chip ${vibe === opt.key ? 'selected' : ''}`}
                      onClick={() => { setVibe(opt.key); loadSongs({ vibe: opt.key }); }}
                    >
                      <span>{opt.icon}</span> {uiLang === 'ta' ? opt.ta : opt.en}
                    </button>
                  ))}
                </div>

                <div className="song-list">
                  {busy && !songs.length ? (
                    <div className="empty-state"><div className="loader"></div><span>Finding your vibe…</span></div>
                  ) : songs.length ? (
                    songs.map((song, idx) => renderSongRow(song, idx, songs))
                  ) : (
                    <div className="empty-state"><Music2 size={22} /><span>{t.emptySongs}</span></div>
                  )}
                </div>
                {model && <p className="model-note"><span className="model-dot"></span>Voice model v{model.version || 2} ready · {model.samples} RAVDESS clips · {model.features || 25} audio features{model.metrics?.top2Accuracy ? ` · Top-1 ${model.metrics.top1Accuracy}% / Top-2 ${model.metrics.top2Accuracy}% (unseen speakers)` : ''}</p>}
              </section>
            </>
          )}

          {/* ==================== MOOD JOURNEY VIEW ==================== */}
          {view === 'journey' && (
            <section className="journey-section">
              <div className="section-head">
                <div>
                  <span className="eyebrow">{t.journeyEyebrow}</span>
                  <h2 className="big-title">{t.journeyTitle}</h2>
                  <p>{t.journeyDesc}</p>
                </div>
                {journeyData?.avgSmoothness && (
                  <div className="smooth-badge">
                    <strong>{journeyData.avgSmoothness}%</strong>
                    <span>{t.smoothness}</span>
                  </div>
                )}
              </div>

              {sharedBanner && (
                <div className="shared-banner">
                  <Share2 size={15} /> {t.sharedBanner}
                </div>
              )}

              <div className="preset-row">
                <span className="preset-label">{t.presetsLabel}:</span>
                {JOURNEY_PRESETS.map(p => (
                  <button type="button" key={p.id} className="preset-chip" onClick={() => applyPreset(p)}>
                    {p.icon} {uiLang === 'ta' ? p.ta : p.en}
                  </button>
                ))}
              </div>

              <div className="journey-builder">
                <label className="j-field">
                  <span>{t.fromLabel}</span>
                  <select value={fromMood} onChange={e => setFromMood(e.target.value)}>
                    {MOODS.map(m => <option key={m.name} value={m.name}>{m.icon} {moodLabel(m.name, uiLang)}</option>)}
                  </select>
                </label>
                <div className="j-arrow" style={{ background: `linear-gradient(90deg, ${moodColor(fromMood)}, ${moodColor(toMood)})` }}>→</div>
                <label className="j-field">
                  <span>{t.toLabel}</span>
                  <select value={toMood} onChange={e => setToMood(e.target.value)}>
                    {MOODS.map(m => <option key={m.name} value={m.name}>{m.icon} {moodLabel(m.name, uiLang)}</option>)}
                  </select>
                </label>
                <label className="j-field">
                  <span>{t.langLabel}</span>
                  <select value={language} onChange={e => setLanguage(e.target.value)}>
                    {languageOptions.map(item => (
                      <option key={item.name} value={item.name}>{item.name === 'All' ? t.allWorld : item.name}</option>
                    ))}
                  </select>
                </label>
                <label className="j-field">
                  <span>{t.vibeFilterLabel}</span>
                  <select value={vibe} onChange={e => setVibe(e.target.value)}>
                    {VIBE_OPTIONS.map(opt => <option key={opt.key} value={opt.key}>{opt.icon} {uiLang === 'ta' ? opt.ta : opt.en}</option>)}
                  </select>
                </label>
                <label className="j-field small">
                  <span>{t.stepsLabel}</span>
                  <select value={journeySteps} onChange={e => setJourneySteps(Number(e.target.value))}>
                    {[4, 6, 8].map(n => <option key={n} value={n}>{n}</option>)}
                  </select>
                </label>
                <button type="button" className="primary-cta" onClick={() => { setSharedBanner(false); loadJourney({ fromMood, toMood, steps: journeySteps, language, vibe }); }}>
                  <Sparkles size={15} /> {t.generateJourney}
                </button>
              </div>

              {journeyData?.songs?.length > 0 && (
                <>
                  <JourneyArcSvg
                    songs={journeyData.songs}
                    fromMood={journeyData.fromMood}
                    toMood={journeyData.toMood}
                    activeId={currentTrack?.trackId}
                    onSelect={song => playSong(song, journeyData.songs)}
                  />
                  <div className="journey-actions">
                    <button type="button" className="action-btn" onClick={() => { setSharedBanner(false); loadJourney({ seed: String(Date.now()) }); }}>
                      <RefreshCw size={14} /> {t.shuffleJourney}
                    </button>
                    <button type="button" className="action-btn" onClick={copyJourneyShare}>
                      <Link2 size={14} /> {t.copyJourneyLink}
                    </button>
                    <button type="button" className="action-btn accent" onClick={handleDownloadPoster}>
                      <Download size={14} /> {t.downloadPoster}
                    </button>
                  </div>
                  <div className="song-list">
                    {journeyData.songs.map((song, idx) => renderSongRow(song, idx, journeyData.songs, { showTransition: true, accentMood: idx < journeyData.songs.length / 2 ? journeyData.fromMood : journeyData.toMood }))}
                  </div>
                </>
              )}
              {busy && !journeyData && <div className="empty-state"><div className="loader"></div><span>Crafting your emotional arc…</span></div>}
            </section>
          )}

          {/* ==================== WORLD LIVE SEARCH ==================== */}
          {view === 'world' && (
            <section className="world-section">
              <div className="section-head">
                <div>
                  <span className="eyebrow">{t.worldEyebrow}</span>
                  <h2 className="big-title">{t.worldTitle}</h2>
                  <p>{t.worldDesc}</p>
                </div>
              </div>

              <form className="world-search-bar" onSubmit={e => { e.preventDefault(); runWorldSearch(worldQuery, worldCountry); }}>
                <Search size={18} />
                <input
                  value={worldQuery}
                  onChange={e => setWorldQuery(e.target.value)}
                  placeholder={t.worldPlaceholder}
                />
                <select value={worldCountry} onChange={e => { setWorldCountry(e.target.value); if (worldQuery.trim()) runWorldSearch(worldQuery, e.target.value); }} aria-label={t.regionLabel}>
                  <option value="IN">IN (India)</option>
                  <option value="US">US (Global)</option>
                  <option value="GB">UK</option>
                  <option value="KR">KR (Korea)</option>
                  <option value="JP">JP (Japan)</option>
                  <option value="ES">ES (Spain)</option>
                  <option value="FR">FR (France)</option>
                  <option value="AE">AE (Middle East)</option>
                </select>
                <button type="submit" className="primary-cta small" disabled={worldBusy}>{t.searchBtn}</button>
              </form>

              <div className="vibe-chips">
                {WORLD_QUICK_SEARCHES.map(tag => (
                  <button type="button" key={tag} className="vibe-chip" onClick={() => runWorldSearch(tag, worldCountry)}>{tag}</button>
                ))}
              </div>

              <div className="song-list">
                {worldBusy ? (
                  <div className="empty-state"><div className="loader"></div><span>Searching worldwide catalog…</span></div>
                ) : worldSongs.length ? (
                  worldSongs.map((song, idx) => renderSongRow(song, idx, worldSongs, { hideMatch: true }))
                ) : (
                  <div className="empty-state"><Globe size={22} /><span>{t.searchEmpty}</span></div>
                )}
              </div>
            </section>
          )}

          {/* ==================== BLIND VIBE GEMS ==================== */}
          {view === 'gems' && (
            <section className="gems-section">
              <div className="section-head">
                <div>
                  <span className="eyebrow">{t.gemsEyebrow}</span>
                  <h2 className="big-title">{t.gemsTitle}</h2>
                  <p>{t.gemsDesc}</p>
                </div>
                <button type="button" className="primary-cta small" disabled={busy} onClick={() => loadGems()}>
                  <RefreshCw size={14} /> {t.newGemsBtn}
                </button>
              </div>

              <div className="gems-filter">
                <select value={mood} onChange={e => { setMood(e.target.value); loadGems({ mood: e.target.value }); }}>
                  {MOODS.map(m => <option key={m.name} value={m.name}>{m.icon} {moodLabel(m.name, uiLang)}</option>)}
                </select>
                <select value={language} onChange={e => { setLanguage(e.target.value); loadGems({ language: e.target.value, resetSeen: true }); }}>
                  {languageOptions.map(item => (
                    <option key={item.name} value={item.name}>{item.name === 'All' ? t.allWorld : item.name}</option>
                  ))}
                </select>
                <select value={vibe} onChange={e => { setVibe(e.target.value); loadGems({ vibe: e.target.value, resetSeen: true }); }}>
                  {VIBE_OPTIONS.map(opt => <option key={opt.key} value={opt.key}>{opt.icon} {uiLang === 'ta' ? opt.ta : opt.en}</option>)}
                </select>
                {seenCount > 6 && (
                  <button type="button" className="action-btn" onClick={() => loadGems({ resetSeen: true })}>
                    {t.resetSeen} ({seenCount})
                  </button>
                )}
              </div>

              <div className="vibe-chips">
                {[
                  ['genz', '⚡ ' + t.eraGenz],
                  ['2010s', '🎧 ' + t.era2010s],
                  ['90s', '📼 ' + t.era90s],
                  ['all', '🌐 ' + t.eraAll]
                ].map(([key, label]) => (
                  <button
                    type="button"
                    key={key}
                    className={`vibe-chip ${gemsEra === key ? 'selected' : ''}`}
                    onClick={() => { setGemsEra(key); loadGems({ era: key, resetSeen: true }); }}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="gems-grid">
                {gems.map(gem => {
                  const flipped = flippedIds.has(gem.trackId);
                  const isFav = favorites.some(f => f.trackId === gem.trackId);
                  const toggleFlip = () => {
                    setFlippedIds(prev => {
                      const next = new Set(prev);
                      if (next.has(gem.trackId)) next.delete(gem.trackId); else next.add(gem.trackId);
                      return next;
                    });
                  };
                  return (
                    <div key={gem.trackId} className={`gem-card ${flipped ? 'flipped' : ''}`} onClick={toggleFlip}>
                      <div className="gem-inner">
                        <div className="gem-front">
                          <div className="gem-top">
                            <span className="chip vibe">{vibeLabel(gem.vibe, uiLang)}</span>
                            <span className="chip">{gem.language}</span>
                          </div>
                          <div className="gem-bpm"><strong>{gem.tempo || '—'}</strong><span>BPM · {gem.mode === 'Major' ? t.modeMajor : gem.mode === 'Minor' ? t.modeMinor : gem.mode} · {gem.year || 'Classic'}</span></div>
                          <div className="dna-meters">
                            {[
                              [t.dnaEnergy, gem.energy],
                              [t.dnaPositivity, gem.valence],
                              [t.dnaAcoustic, gem.acousticness],
                              [t.dnaDance, gem.danceability]
                            ].map(([label, val]) => (
                              <div key={label} className="dna-meter">
                                <span>{label}</span>
                                <div className="bar"><i style={{ width: `${Math.round((val || 0) * 100)}%` }}></i></div>
                                <b>{Math.round((val || 0) * 100)}%</b>
                              </div>
                            ))}
                          </div>
                          <span className="flip-hint"><Sparkles size={13} /> {t.flipHint}</span>
                        </div>
                        <div className="gem-back">
                          <div className="gem-reveal-art">
                            {gem.artworkUrl ? <img src={gem.artworkUrl} alt="" /> : <Disc3 size={34} />}
                          </div>
                          <h3>{gem.trackName}</h3>
                          <p>{gem.artistName}</p>
                          <div className="gem-back-actions" onClick={e => e.stopPropagation()}>
                            <button type="button" className="primary-cta small" onClick={() => playSong(gem, gems)}>
                              <Play size={14} /> {t.playPreview}
                            </button>
                            <button type="button" className={`favorite-button ${isFav ? 'saved' : ''}`} onClick={() => toggleFavorite(gem)} aria-label="Save gem">
                              <Heart size={15} />
                            </button>
                            {gem.trackUrl && (
                              <a className="ext-button" href={gem.trackUrl} target="_blank" rel="noopener noreferrer" aria-label={t.openSpotify}>
                                <ExternalLink size={14} />
                              </a>
                            )}
                          </div>
                          <span className="flip-hint">{t.tapBack}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
              {busy && !gems.length && <div className="empty-state"><div className="loader"></div><span>Finding hidden gems…</span></div>}
            </section>
          )}

          {/* ==================== FAVORITES VIEW ==================== */}
          {view === 'favorites' && (
            <section className="music-section">
              <div className="section-head">
                <div>
                  <span className="eyebrow muted">{t.favEyebrow}</span>
                  <h2 className="big-title">{t.favTitle}</h2>
                  <p>{t.favDesc}</p>
                </div>
                {favorites.length > 0 && (
                  <button type="button" className="action-btn" onClick={copyFavoritesShare}>
                    <Link2 size={14} /> {t.copyFavLink}
                  </button>
                )}
              </div>
              <div className="song-list">
                {favorites.length ? (
                  favorites.map((song, idx) => renderSongRow(song, idx, favorites, { hideMatch: true }))
                ) : (
                  <div className="empty-state"><Heart size={22} /><span>{t.emptyFavs}</span></div>
                )}
              </div>
            </section>
          )}

          <footer>
            <span>{t.footerLeft}</span>
            <span>{t.footerRight}</span>
          </footer>
        </div>
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="mobile-nav" aria-label="Main navigation">
        {[
          ['discover', Radio, t.navDiscover],
          ['journey', Compass, t.navJourney],
          ['world', Globe, t.navWorld],
          ['gems', Gem, t.navGems],
          ['favorites', Heart, t.navFavorites]
        ].map(([key, Icon, label]) => (
          <button key={key} type="button" className={view === key ? 'active' : ''} onClick={() => setView(key)}>
            <Icon size={18} />
            <span>{label}</span>
          </button>
        ))}
      </nav>

      {/* Sticky 30s Inline Audio Player */}
      {currentTrack && (
        <div className="mini-player">
          <div className="mp-track">
            {currentTrack.artworkUrl ? <img src={currentTrack.artworkUrl} alt="" /> : <div className="mp-cover"><Disc3 size={18} /></div>}
            <div className="mp-meta">
              <strong>{currentTrack.trackName}</strong>
              <span>{currentTrack.artistName}</span>
            </div>
          </div>
          <div className="mp-controls">
            <div className="mp-buttons">
              <button type="button" onClick={() => stepQueue(-1)} aria-label="Previous"><SkipBack size={16} /></button>
              <button type="button" className="mp-play" onClick={() => playSong(currentTrack)} aria-label="Play or pause">
                {isPlaying ? <Pause size={17} /> : <Play size={17} />}
              </button>
              <button type="button" onClick={() => stepQueue(1)} aria-label="Next"><SkipForward size={16} /></button>
            </div>
            <div className="mp-progress">
              <span>{formatTime(progress)}</span>
              <input
                type="range" min="0" max={duration || 30} step="0.1" value={progress}
                onChange={e => {
                  const val = Number(e.target.value);
                  setProgress(val);
                  if (audioRef.current) audioRef.current.currentTime = val;
                }}
              />
              <span>{formatTime(duration || 30)}</span>
            </div>
          </div>
          <div className="mp-right">
            <button type="button" className={`auto-dj-btn ${autoDj ? 'on' : ''}`} onClick={() => setAutoDj(a => !a)} title={t.autoDj}>
              <SlidersHorizontal size={13} /> <span>{t.autoDj}</span>
            </button>
            {currentTrack.trackUrl && (
              <a href={currentTrack.trackUrl} target="_blank" rel="noopener noreferrer" className="ext-button" title={t.openSpotify}>
                <ExternalLink size={15} />
              </a>
            )}
            <button type="button" className="icon-close" onClick={() => { audioRef.current?.pause(); setIsPlaying(false); setCurrentTrack(null); }} aria-label="Close player">
              <X size={15} />
            </button>
          </div>
        </div>
      )}

      <audio
        ref={audioRef}
        onTimeUpdate={e => setProgress(e.currentTarget.currentTime)}
        onLoadedMetadata={e => setDuration(e.currentTarget.duration)}
        onEnded={() => {
          setIsPlaying(false);
          if (autoDj && activeQueue.length > 1) stepQueue(1);
        }}
      />
    </div>
  );
}
