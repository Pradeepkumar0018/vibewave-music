// In-browser 16-bit PCM mono WAV recorder + synthesized Web Audio ambient soundscape

function encodeWav(samples, sampleRate) {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const writeStr = (offset, str) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, samples.length * 2, true);
  let offset = 44;
  for (let i = 0; i < samples.length; i++, offset += 2) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Blob([view], { type: 'audio/wav' });
}

export async function recordVoiceWav({ durationMs = 4000, onLevel, signal }) {
  if (!navigator.mediaDevices?.getUserMedia) {
    const err = new Error('UNSUPPORTED');
    err.code = 'UNSUPPORTED';
    throw err;
  }
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  const ctx = new AudioCtx();
  const source = ctx.createMediaStreamSource(stream);
  const processor = ctx.createScriptProcessor(4096, 1, 1);
  const chunks = [];
  let total = 0;

  source.connect(processor);
  processor.connect(ctx.destination);

  return new Promise((resolve, reject) => {
    let finished = false;
    const cleanup = () => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      try { processor.disconnect(); source.disconnect(); } catch { /* ignore */ }
      stream.getTracks().forEach(track => track.stop());
      ctx.close().catch(() => {});
    };

    const finalize = () => {
      if (finished) return;
      cleanup();
      const merged = new Float32Array(total);
      let pos = 0;
      for (const chunk of chunks) { merged.set(chunk, pos); pos += chunk.length; }
      if (merged.length < ctx.sampleRate * 0.25) {
        reject(new Error('Recording was too short.'));
        return;
      }
      resolve(encodeWav(merged, ctx.sampleRate));
    };

    processor.onaudioprocess = event => {
      const input = event.inputBuffer.getChannelData(0);
      const copy = new Float32Array(input);
      chunks.push(copy);
      total += copy.length;
      if (onLevel) {
        let sum = 0;
        for (let i = 0; i < copy.length; i += 4) sum += copy[i] * copy[i];
        onLevel(Math.min(1, Math.sqrt(sum / (copy.length / 4)) * 4.5));
      }
    };

    const timer = setTimeout(finalize, durationMs);
    if (signal) signal.addEventListener('abort', finalize, { once: true });
  });
}

// Synthesized Web Audio ambient engine (zero copyrighted files)
export class AmbientEngine {
  constructor() {
    this.ctx = null;
    this.nodes = {};
    this.gains = {};
    this.levels = { rain: 0, vinyl: 0, ocean: 0, drone: 0 };
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  makeNoiseBuffer(seconds = 3) {
    const length = this.ctx.sampleRate * seconds;
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      // Pink-ish warm noise
      data[i] = (last + 0.04 * white) / 1.04;
      last = data[i];
      data[i] *= 2.4;
    }
    return buffer;
  }

  initChannel(type) {
    if (this.gains[type]) return;
    this.ensureContext();
    const masterGain = this.ctx.createGain();
    masterGain.gain.value = 0;
    masterGain.connect(this.ctx.destination);
    this.gains[type] = masterGain;

    if (type === 'rain') {
      const src = this.ctx.createBufferSource();
      src.buffer = this.makeNoiseBuffer(3);
      src.loop = true;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1150;
      filter.Q.value = 0.55;
      src.connect(filter);
      filter.connect(masterGain);
      src.start();
      this.nodes.rain = src;
    } else if (type === 'ocean') {
      const src = this.ctx.createBufferSource();
      src.buffer = this.makeNoiseBuffer(4);
      src.loop = true;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 340;
      const lfo = this.ctx.createOscillator();
      const lfoGain = this.ctx.createGain();
      lfo.frequency.value = 0.11;
      lfoGain.gain.value = 210;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      src.connect(filter);
      filter.connect(masterGain);
      src.start();
      lfo.start();
      this.nodes.ocean = [src, lfo];
    } else if (type === 'vinyl') {
      const length = this.ctx.sampleRate * 3;
      const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() > 0.996 ? (Math.random() * 2 - 1) * 0.65 : (Math.random() * 2 - 1) * 0.015;
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = 1800;
      src.connect(filter);
      filter.connect(masterGain);
      src.start();
      this.nodes.vinyl = src;
    } else if (type === 'drone') {
      const freqs = [110, 164.81, 220.5];
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      filter.connect(masterGain);
      const oscs = freqs.map((f, idx) => {
        const osc = this.ctx.createOscillator();
        osc.type = idx === 1 ? 'triangle' : 'sine';
        osc.frequency.value = f;
        const g = this.ctx.createGain();
        g.gain.value = idx === 0 ? 0.22 : 0.12;
        osc.connect(g);
        g.connect(filter);
        osc.start();
        return osc;
      });
      this.nodes.drone = oscs;
    }
  }

  setLevel(type, level) {
    const safe = Math.max(0, Math.min(1, Number(level) || 0));
    this.levels[type] = safe;
    if (safe > 0) this.initChannel(type);
    if (!this.gains[type] || !this.ctx) return;
    const scale = type === 'drone' ? 0.22 : type === 'rain' ? 0.26 : 0.3;
    this.gains[type].gain.setTargetAtTime(safe * scale, this.ctx.currentTime, 0.15);
  }

  stopAll() {
    for (const key of Object.keys(this.levels)) {
      this.setLevel(key, 0);
    }
  }
}
