const clamp = (n, low, high) => Math.max(low, Math.min(high, n));

function fftMagnitudes(input) {
  const n = input.length, re = input.slice(), im = new Float64Array(n);
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const angle = -2 * Math.PI / len, wr0 = Math.cos(angle), wi0 = Math.sin(angle);
    for (let i = 0; i < n; i += len) {
      let wr = 1, wi = 0;
      for (let j = 0; j < len / 2; j++) {
        const u = i + j, v = u + len / 2, vr = re[v] * wr - im[v] * wi, vi = re[v] * wi + im[v] * wr;
        re[v] = re[u] - vr; im[v] = im[u] - vi; re[u] += vr; im[u] += vi;
        const next = wr * wr0 - wi * wi0; wi = wr * wi0 + wi * wr0; wr = next;
      }
    }
  }
  return Array.from({ length: n / 2 }, (_, i) => Math.hypot(re[i], im[i]));
}

function hzToMel(hz) { return 2595 * Math.log10(1 + hz / 700); }
function melToHz(mel) { return 700 * (10 ** (mel / 2595) - 1); }

function computeLogMelBands(mags, sampleRate, fftSize, numBands = 12) {
  const fMin = 80;
  const fMax = Math.min(sampleRate / 2, 7600);
  const melMin = hzToMel(fMin);
  const melMax = hzToMel(fMax);
  const points = Array.from({ length: numBands + 2 }, (_, i) =>
    melToHz(melMin + (i / (numBands + 1)) * (melMax - melMin))
  );
  const binHz = sampleRate / fftSize;
  const bands = new Float64Array(numBands);

  for (let b = 0; b < numBands; b++) {
    const fLeft = points[b];
    const fCenter = points[b + 1];
    const fRight = points[b + 2];
    const startBin = Math.max(1, Math.floor(fLeft / binHz));
    const endBin = Math.min(mags.length - 1, Math.ceil(fRight / binHz));
    let energy = 0;
    for (let k = startBin; k <= endBin; k++) {
      const f = k * binHz;
      const weight = f < fCenter
        ? (f - fLeft) / Math.max(1e-6, fCenter - fLeft)
        : (fRight - f) / Math.max(1e-6, fRight - fCenter);
      energy += mags[k] * mags[k] * Math.max(0, weight);
    }
    bands[b] = Math.log(energy + 1e-8);
  }
  return bands;
}

function computeDct(logMel, numCoeffs = 10) {
  const n = logMel.length;
  const out = new Array(numCoeffs).fill(0);
  for (let k = 1; k <= numCoeffs; k++) {
    let sum = 0;
    for (let i = 0; i < n; i++) {
      sum += logMel[i] * Math.cos((Math.PI * k * (i + 0.5)) / n);
    }
    out[k - 1] = sum * Math.sqrt(2 / n);
  }
  return out;
}

export function wavSamples(buffer) {
  if (buffer.length < 44 || buffer.toString('ascii', 0, 4) !== 'RIFF' || buffer.toString('ascii', 8, 12) !== 'WAVE') {
    throw new Error('Please upload a valid WAV recording.');
  }
  let offset = 12, fmt = null, data = null;
  while (offset + 8 <= buffer.length) {
    const id = buffer.toString('ascii', offset, offset + 4), size = buffer.readUInt32LE(offset + 4), start = offset + 8;
    if (id === 'fmt ') fmt = { format: buffer.readUInt16LE(start), channels: buffer.readUInt16LE(start + 2), rate: buffer.readUInt32LE(start + 4), bits: buffer.readUInt16LE(start + 14) };
    if (id === 'data') { data = buffer.subarray(start, Math.min(start + size, buffer.length)); break; }
    offset = start + size + (size % 2);
  }
  const bytesPerSample = fmt?.bits / 8;
  const supportedPcm = fmt?.format === 1 && [8, 16, 24, 32].includes(fmt.bits);
  const supportedFloat = fmt?.format === 3 && [32, 64].includes(fmt.bits);
  if (!fmt || !data || (!supportedPcm && !supportedFloat)) {
    throw new Error('Use a PCM or float WAV file for voice analysis.');
  }
  const frameBytes = fmt.channels * bytesPerSample;
  const count = Math.floor(data.length / frameBytes);
  const samples = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    let sum = 0;
    for (let ch = 0; ch < fmt.channels; ch++) {
      const pos = i * frameBytes + ch * bytesPerSample;
      let value;
      if (fmt.format === 3) value = fmt.bits === 32 ? data.readFloatLE(pos) : data.readDoubleLE(pos);
      else if (fmt.bits === 8) value = (data.readUInt8(pos) - 128) / 128;
      else if (fmt.bits === 16) value = data.readInt16LE(pos) / 32768;
      else if (fmt.bits === 24) { let n = data.readUIntLE(pos, 3); if (n & 0x800000) n -= 0x1000000; value = n / 8388608; }
      else value = data.readInt32LE(pos) / 2147483648;
      sum += Number.isFinite(value) ? value : 0;
    }
    samples[i] = sum / fmt.channels;
  }
  return { samples, sampleRate: fmt.rate };
}

function mean(arr) {
  return arr.length ? arr.reduce((s, v) => s + v, 0) / arr.length : 0;
}

function std(arr, m = mean(arr)) {
  return arr.length ? Math.sqrt(arr.reduce((s, v) => s + (v - m) ** 2, 0) / arr.length) : 0;
}

// Version 2: Silence-trimmed, peak-normalized 16kHz speech features
// Captures energy dynamics, spectral shape (centroid/rolloff/flatness), ZCR, pitch contour & 10 MFCCs (mean + std)
export function extractFeatures(buffer) {
  const { samples, sampleRate } = wavSamples(buffer);
  if (samples.length < sampleRate * 0.25) {
    throw new Error('Please use a recording at least a quarter second long.');
  }

  // Resample down to ~16 kHz by averaging bins (reduces aliasing vs naive striding)
  const targetRate = 16000;
  const ratio = Math.max(1, sampleRate / targetRate);
  const outLen = Math.floor(samples.length / ratio);
  const reduced = new Float32Array(outLen);
  let peak = 0;
  for (let i = 0; i < outLen; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(samples.length, Math.floor((i + 1) * ratio));
    let s = 0;
    for (let j = start; j < end; j++) s += samples[j];
    const v = s / Math.max(1, end - start);
    reduced[i] = v;
    const av = Math.abs(v);
    if (av > peak) peak = av;
  }

  if (peak < 1e-4) {
    throw new Error('The recording is mostly silent. Try speaking closer to the mic.');
  }

  // Peak normalize so mic distance / volume doesn't dominate emotion
  const invPeak = 1 / peak;
  for (let i = 0; i < reduced.length; i++) reduced[i] *= invPeak;

  // Frame analysis with silence gating
  const frameSize = 512;
  const hop = 256;
  const totalFrames = Math.floor((reduced.length - frameSize) / hop);
  if (totalFrames < 3) throw new Error('The recording is too short to analyze.');

  const allRms = [];
  for (let f = 0; f < totalFrames; f++) {
    const start = f * hop;
    let p = 0;
    for (let j = 0; j < frameSize; j++) { const v = reduced[start + j]; p += v * v; }
    allRms.push(Math.sqrt(p / frameSize));
  }
  const maxRms = Math.max(...allRms, 1e-5);
  const activeThreshold = Math.max(0.035, maxRms * 0.14);

  const activeIndices = [];
  for (let f = 0; f < totalFrames; f++) {
    if (allRms[f] >= activeThreshold) activeIndices.push(f);
  }
  const chosenFrames = activeIndices.length >= 4
    ? activeIndices
    : Array.from({ length: totalFrames }, (_, i) => i);

  // Sample up to 36 evenly spaced active frames for fast, stable inference
  const maxSamples = Math.min(36, chosenFrames.length);
  const step = chosenFrames.length / maxSamples;

  const rmsDb = [];
  const zcrs = [];
  const centroids = [];
  const rolloffs = [];
  const flatness = [];
  const pitches = [];
  const mfccRows = [];

  for (let idx = 0; idx < maxSamples; idx++) {
    const f = chosenFrames[Math.floor(idx * step)];
    const start = f * hop;
    const chunk = new Float64Array(frameSize);
    let power = 0;
    let zc = 0;
    for (let j = 0; j < frameSize; j++) {
      const v = reduced[start + j];
      // Hann window
      chunk[j] = v * (0.5 - 0.5 * Math.cos((2 * Math.PI * j) / (frameSize - 1)));
      power += v * v;
      if (j && (reduced[start + j] >= 0) !== (reduced[start + j - 1] >= 0)) zc++;
    }
    const rmsVal = Math.sqrt(power / frameSize);
    rmsDb.push(Math.log10(rmsVal + 1e-5));
    zcrs.push(zc / (frameSize - 1));

    const mags = fftMagnitudes(chunk);
    let magSum = 0;
    let weighted = 0;
    let logGeo = 0;
    let totalEnergy = 0;
    for (let b = 1; b < mags.length; b++) {
      const m = mags[b];
      magSum += m;
      weighted += m * b;
      logGeo += Math.log(m + 1e-8);
      totalEnergy += m * m;
    }
    centroids.push(magSum ? weighted / magSum / (frameSize / 2) : 0);

    // Spectral rolloff (85% energy)
    let cum = 0;
    let rollBin = mags.length - 1;
    const targetE = totalEnergy * 0.85;
    for (let b = 1; b < mags.length; b++) {
      cum += mags[b] * mags[b];
      if (cum >= targetE) { rollBin = b; break; }
    }
    rolloffs.push(rollBin / mags.length);

    // Spectral flatness
    const geoMean = Math.exp(logGeo / (mags.length - 1));
    const arithMean = magSum / (mags.length - 1) + 1e-8;
    flatness.push(clamp(geoMean / arithMean, 0, 1));

    // Normalized autocorrelation pitch estimate (70Hz - 420Hz @ 16kHz -> lags 38..228)
    let bestLag = 0;
    let bestCorr = -Infinity;
    let zeroLag = 0;
    for (let j = 0; j < frameSize; j++) zeroLag += chunk[j] * chunk[j];
    for (let lag = 38; lag <= 228; lag += 2) {
      let c = 0;
      for (let j = 0; j < frameSize - lag; j++) c += chunk[j] * chunk[j + lag];
      if (c > bestCorr) { bestCorr = c; bestLag = lag; }
    }
    const voicedConfidence = zeroLag > 0 ? bestCorr / zeroLag : 0;
    if (voicedConfidence > 0.35 && bestLag) {
      pitches.push(clamp(targetRate / bestLag, 70, 420) / 420);
    }

    // 16 Mel bands -> 10 MFCCs (captures vocal timbre & emotional brightness!)
    const mel = computeLogMelBands(mags, targetRate, frameSize, 16);
    mfccRows.push(computeDct(mel, 10));
  }

  const rmsMean = mean(rmsDb);
  const zcrMean = mean(zcrs);
  const centMean = mean(centroids);
  const rollMean = mean(rolloffs);
  const flatMean = mean(flatness);
  const pitchMean = pitches.length ? mean(pitches) : 0.38;
  const pitchStd = pitches.length > 2 ? std(pitches, pitchMean) : 0;

  const features = [
    rmsMean,
    std(rmsDb, rmsMean),
    zcrMean,
    std(zcrs, zcrMean),
    centMean,
    std(centroids, centMean),
    rollMean,
    flatMean,
    pitchMean,
    pitchStd,
    pitches.length / maxSamples
  ];

  // Append 10 MFCC means + 4 key MFCC stds (25 total features)
  for (let c = 0; c < 10; c++) {
    const col = mfccRows.map(row => row[c]);
    features.push(mean(col));
  }
  for (let c = 0; c < 4; c++) {
    const col = mfccRows.map(row => row[c]);
    features.push(std(col));
  }

  // Replace any accidental NaN/Infinity
  return features.map(v => (Number.isFinite(v) ? v : 0));
}
