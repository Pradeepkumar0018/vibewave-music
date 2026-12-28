# VibeWave Music — Version 3.0

Zero-login, bilingual (**English / தமிழ்**) mood-journey music discovery across **62,239 catalog tracks** (Tamil, English, Global, Korean, Hindi, Telugu, Malayalam) plus **live worldwide song search and 30-second audio previews**.

Built with React, Vite, Node.js, Express, Web Audio API, HTML5 Canvas, and optional MongoDB persistence for anonymous favorites.

## What's New in Version 3.0

- **Mood Journey (Emotional Arc DJ):** Move from a starting mood to a destination mood (for example `Sad → Happy` or `Stress → Peace`) with smoothstep valence/energy/tempo progression, DJ transition flow scores, an interactive SVG arc chart, and one-tap presets.
- **Full Global Audio DNA Catalog:** Unlocks all 62,239 unique tracks (1971–2024) including Tamil (12,609), English (23,389), Global (13,005), Korean (6,893), Hindi (5,740), Telugu (321), and Malayalam (282). Filter by era and vibe tag (`Love & Melody`, `Rap & Hip-Hop`, `Dance & Kuthu`, `Chill`, `Acoustic`, `Intense`, `Instrumental`).
- **World Live Search & On-Demand 30s Previews:** Proxies the free, no-key public iTunes Search API (`/api/global/search` and `/api/preview`) so users can search any song in the world and play 30-second previews directly in VibeWave's sticky bottom player with Auto-Next (with Spotify kept as fallback).
- **Live Voice Vibe Check & Tap-BPM:** Record 4 seconds straight from the browser microphone into a 16-bit PCM WAV clip (or upload a WAV file), view the multi-emotion blend breakdown, and jump straight into a Mood Journey. Includes a Tap-Your-Beat BPM detector.
- **Blind Vibe Gems:** 3D flip cards hide song titles behind their real audio DNA (BPM, key mode, energy, positivity, acousticness, danceability) for unbiased discovery.
- **Zero-Login Sharing & Story Poster:** Share exact Mood Journeys or Favorites via compact URL hash capsules (`#capsule=...`), and export a 1080×1920 Mood Journey PNG poster directly from the browser.
- **Bilingual `EN / தமிழ்` Interface & Synthesized Ambient Atmosphere:** Switch languages anytime (saved in `localStorage`) and layer zero-download Web Audio rain, vinyl crackle, ocean breeze, or warm night drone.

## Run locally

Requirements: Node.js 20 or newer and npm.

```powershell
npm install
npm run dev
```

Open <http://localhost:5173>. The Vite development server forwards `/api` requests to the Express API at <http://localhost:4000>.

The generated voice model is included at `server/models/emotion-knn.json`. To rebuild it from the labeled WAV files, run:

```powershell
npm run train:model
```

Voice analysis is performed in memory and is not saved by the app. The voice result is an experimental KNN estimate based on labeled RAVDESS clips, not a validated clinical or psychometric measure.

## API Endpoints

- `GET /api/health` service, catalog, and model status
- `GET /api/meta` catalog counts, languages, vibes, and year range
- `GET /api/songs?language=Tamil` catalog browse
- `GET /api/recommendations?mood=Happy&blendMood=Calm&language=Tamil&vibe=love&bpm=110&era=all` multi-feature mood-matched songs
- `GET /api/journey?from=Sad&to=Happy&steps=6&language=Tamil&vibe=all` transition-smoothed emotional arc
- `GET /api/gems?mood=Calm&language=All&vibe=all` hidden-gem discovery
- `GET /api/global/search?q=Tamil%20Rap&country=IN` live worldwide search with 30s previews
- `GET /api/preview?title=...&artist=...&country=IN` on-demand 30s preview lookup
- `POST /api/tracks/resolve` hydrate compact zero-login `#capsule=...` track ID lists
- `POST /api/emotion/analyze` multipart WAV upload returning emotion blend breakdown
- `GET/POST/DELETE /api/favorites` anonymous cookie-synced saved songs

## MongoDB (Optional)

The app works with zero database setup using the local catalog and browser `localStorage` (plus anonymous URL-hash sharing). To persist favorites in MongoDB, set `MONGODB_URI` and a long random `FAVORITES_SESSION_SECRET` in `server/.env` (or in Vercel environment variables).

## Deploy to Vercel

Keep the repository root as the Vercel project root. The included `vercel.json` builds the Vite client (`client/dist`) and serves the Express API from `api/[...path].js`.
