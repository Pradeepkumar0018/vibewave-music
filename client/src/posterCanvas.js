import { moodColor, moodLabel } from './i18n.js';

// Encode / decode zero-login share capsules in URL hash
export function encodeShareHash(payload) {
  try {
    const json = JSON.stringify(payload);
    const bytes = new TextEncoder().encode(json);
    let binary = '';
    for (const b of bytes) binary += String.fromCharCode(b);
    return `#capsule=${btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
  } catch {
    return '';
  }
}

export function decodeShareHash() {
  try {
    const hash = window.location.hash || '';
    const match = hash.match(/#capsule=([A-Za-z0-9\-_]+)/);
    if (!match) return null;
    const base64 = match[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, c => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function downloadJourneyPoster({ fromMood, toMood, language, songs, avgSmoothness, uiLang = 'en' }) {
  const W = 1080;
  const H = 1920;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  const c1 = moodColor(fromMood);
  const c2 = moodColor(toMood);

  // Dark obsidian base
  ctx.fillStyle = '#0d0d11';
  ctx.fillRect(0, 0, W, H);

  // Dual mood aura glows
  const g1 = ctx.createRadialGradient(220, 320, 40, 220, 320, 680);
  g1.addColorStop(0, `${c1}55`);
  g1.addColorStop(1, 'transparent');
  ctx.fillStyle = g1;
  ctx.fillRect(0, 0, W, H);

  const g2 = ctx.createRadialGradient(860, 1250, 60, 860, 1250, 760);
  g2.addColorStop(0, `${c2}50`);
  g2.addColorStop(1, 'transparent');
  ctx.fillStyle = g2;
  ctx.fillRect(0, 0, W, H);

  // Outer card border
  roundRect(ctx, 56, 56, W - 112, H - 112, 42);
  ctx.strokeStyle = '#ffffff1f';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Brand header
  ctx.fillStyle = '#ffffffb8';
  ctx.font = '700 28px Manrope, sans-serif';
  ctx.fillText('VIBEWAVE MUSIC · MOOD JOURNEY', 110, 155);

  ctx.fillStyle = '#ffffff6e';
  ctx.font = '500 24px DM Sans, sans-serif';
  const dateStr = new Date().toLocaleDateString(uiLang === 'ta' ? 'ta-IN' : 'en-US', { day: 'numeric', month: 'short', year: 'numeric' });
  ctx.fillText(`${language} · ${dateStr}`, 110, 200);

  // Big title
  ctx.fillStyle = '#f5f2f7';
  ctx.font = '800 84px Manrope, sans-serif';
  ctx.fillText(moodLabel(fromMood, uiLang), 110, 345);

  const arrowGrad = ctx.createLinearGradient(110, 390, 700, 390);
  arrowGrad.addColorStop(0, c1);
  arrowGrad.addColorStop(1, c2);
  ctx.fillStyle = arrowGrad;
  ctx.font = '700 44px Manrope, sans-serif';
  ctx.fillText('↓', 116, 415);

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 84px Manrope, sans-serif';
  ctx.fillText(moodLabel(toMood, uiLang), 110, 515);

  // Arc Graph Box
  roundRect(ctx, 100, 585, W - 200, 300, 28);
  ctx.fillStyle = '#ffffff0a';
  ctx.fill();
  ctx.strokeStyle = '#ffffff18';
  ctx.stroke();

  if (songs.length > 0) {
    const padX = 165;
    const width = W - padX * 2;
    const pts = songs.map((song, i) => ({
      x: padX + (songs.length === 1 ? width / 2 : (i / (songs.length - 1)) * width),
      y: 830 - Math.max(0.08, Math.min(0.95, song.valence ?? 0.5)) * 185,
      song
    }));

    // Connecting glowing curve
    ctx.beginPath();
    pts.forEach((p, idx) => {
      if (idx === 0) ctx.moveTo(p.x, p.y);
      else {
        const prev = pts[idx - 1];
        const midX = (prev.x + p.x) / 2;
        ctx.bezierCurveTo(midX, prev.y, midX, p.y, p.x, p.y);
      }
    });
    const curveGrad = ctx.createLinearGradient(pts[0].x, 0, pts[pts.length - 1].x, 0);
    curveGrad.addColorStop(0, c1);
    curveGrad.addColorStop(1, c2);
    ctx.strokeStyle = curveGrad;
    ctx.lineWidth = 8;
    ctx.stroke();

    // Dots
    pts.forEach((p, i) => {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 13, 0, Math.PI * 2);
      ctx.fillStyle = i === 0 ? c1 : i === pts.length - 1 ? c2 : '#f3f0f6';
      ctx.fill();
      ctx.fillStyle = '#ffffffaa';
      ctx.font = '600 20px DM Sans, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(p.song.tempo ? `${p.song.tempo}` : `${i + 1}`, p.x, p.y + 40);
    });
    ctx.textAlign = 'left';
  }

  // Track list
  let y = 980;
  songs.slice(0, 8).forEach((song, index) => {
    roundRect(ctx, 100, y - 50, W - 200, 82, 18);
    ctx.fillStyle = '#ffffff08';
    ctx.fill();

    ctx.fillStyle = index === 0 ? c1 : index === songs.length - 1 ? c2 : '#ffffff66';
    ctx.font = '700 26px Manrope, sans-serif';
    ctx.fillText(String(index + 1).padStart(2, '0'), 130, y);

    const title = song.trackName.length > 34 ? `${song.trackName.slice(0, 33)}…` : song.trackName;
    const artist = song.artistName.length > 42 ? `${song.artistName.slice(0, 41)}…` : song.artistName;
    ctx.fillStyle = '#f5f2f7';
    ctx.font = '600 26px DM Sans, sans-serif';
    ctx.fillText(title, 190, y - 10);

    ctx.fillStyle = '#ffffff75';
    ctx.font = '400 20px DM Sans, sans-serif';
    ctx.fillText(artist, 190, y + 18);

    if (song.tempo) {
      ctx.textAlign = 'right';
      ctx.fillStyle = '#ffffff8a';
      ctx.font = '600 21px Manrope, sans-serif';
      ctx.fillText(`${song.tempo} BPM`, W - 130, y);
      ctx.textAlign = 'left';
    }
    y += 96;
  });

  // Footer
  ctx.fillStyle = '#ffffff5c';
  ctx.font = '600 24px Manrope, sans-serif';
  ctx.fillText(`FLOW ${avgSmoothness || 94}%  ·  ZERO LOGIN  ·  VIBEWAVE-MUSIC.VERCEL.APP`, 110, H - 115);

  const link = document.createElement('a');
  link.download = `vibewave-${fromMood.toLowerCase()}-to-${toMood.toLowerCase()}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}

export function downloadRoastPoster({ mood, language, line, template, stats = [], topSong, uiLang = 'en' }) {
  const W = 1080;
  const H = 1920;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const accent = moodColor(mood);

  ctx.fillStyle = '#0d0d12';
  ctx.fillRect(0, 0, W, H);

  const glow = ctx.createRadialGradient(540, 520, 80, 540, 520, 760);
  glow.addColorStop(0, `${accent}55`);
  glow.addColorStop(1, 'transparent');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  roundRect(ctx, 56, 56, W - 112, H - 112, 46);
  ctx.strokeStyle = `${accent}66`;
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.fillStyle = '#ffffffbb';
  ctx.font = '800 28px Manrope, sans-serif';
  ctx.fillText('VIBEWAVE MUSIC · MEME VIBE CHECK', 112, 160);

  ctx.fillStyle = accent;
  ctx.font = '800 72px Manrope, sans-serif';
  ctx.fillText(moodLabel(mood, uiLang).toUpperCase(), 112, 275);

  ctx.fillStyle = '#b4adb9';
  ctx.font = '600 28px DM Sans, sans-serif';
  ctx.fillText(`${language} · ${template}`, 112, 335);

  // Roast text wrapped
  roundRect(ctx, 100, 410, W - 200, 480, 32);
  ctx.fillStyle = '#ffffff0d';
  ctx.fill();
  ctx.strokeStyle = '#ffffff1e';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#f8f5fc';
  ctx.font = '700 44px DM Sans, sans-serif';
  const words = String(line || '').split(' ');
  let current = '';
  let y = 515;
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > W - 280) {
      ctx.fillText(current, 145, y);
      current = word;
      y += 66;
    } else current = test;
  }
  if (current) ctx.fillText(current, 145, y);

  // Funny Gen-Z stat meters
  let sy = 1000;
  for (const [label, pct] of stats) {
    ctx.fillStyle = '#cfc7d8';
    ctx.font = '700 30px Manrope, sans-serif';
    ctx.fillText(label, 112, sy);
    ctx.textAlign = 'right';
    ctx.fillStyle = accent;
    ctx.fillText(`${pct}%`, W - 112, sy);
    ctx.textAlign = 'left';

    roundRect(ctx, 112, sy + 20, W - 224, 24, 12);
    ctx.fillStyle = '#ffffff18';
    ctx.fill();
    roundRect(ctx, 112, sy + 20, Math.max(24, ((W - 224) * pct) / 100), 24, 12);
    ctx.fillStyle = accent;
    ctx.fill();
    sy += 118;
  }

  // Prescribed song
  if (topSong) {
    roundRect(ctx, 100, 1430, W - 200, 220, 30);
    ctx.fillStyle = `${accent}1e`;
    ctx.fill();
    ctx.strokeStyle = `${accent}66`;
    ctx.stroke();

    ctx.fillStyle = accent;
    ctx.font = '800 24px Manrope, sans-serif';
    ctx.fillText('PRESCRIBED TRACK', 142, 1492);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 40px Manrope, sans-serif';
    const title = topSong.trackName.length > 30 ? `${topSong.trackName.slice(0, 29)}…` : topSong.trackName;
    ctx.fillText(title, 142, 1554);
    ctx.fillStyle = '#d3cbd9';
    ctx.font = '500 28px DM Sans, sans-serif';
    const artist = topSong.artistName.length > 38 ? `${topSong.artistName.slice(0, 37)}…` : topSong.artistName;
    ctx.fillText(artist, 142, 1602);
  }

  ctx.fillStyle = '#ffffff6e';
  ctx.font = '700 24px Manrope, sans-serif';
  ctx.fillText('ZERO LOGIN  ·  VIBEWAVE-MUSIC.VERCEL.APP', 112, H - 110);

  const link = document.createElement('a');
  link.download = `vibewave-roast-${mood.toLowerCase()}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}
