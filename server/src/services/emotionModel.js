import { readFile } from 'node:fs/promises';
import { modelPath } from '../config.js';
import { extractFeatures } from './audioFeatures.js';

let modelCache;
export async function loadModel() {
  if (modelCache) return modelCache;
  try {
    modelCache = JSON.parse(await readFile(modelPath, 'utf8'));
    return modelCache;
  } catch {
    return null;
  }
}

function describeVoiceTraits(input, means, scales) {
  const z = (idx) => (input[idx] - (means?.[idx] ?? 0)) / (scales?.[idx] || 1);
  const traits = [];
  if (input.length >= 11) {
    // v2 features: 0=rmsDbMean, 1=rmsDbStd, 4=centroid, 8=pitchMean, 9=pitchStd
    const energyZ = z(0);
    const brightZ = z(4);
    const pitchVarZ = z(9);
    if (energyZ > 0.55) traits.push('High energy');
    else if (energyZ < -0.55) traits.push('Soft & low energy');
    else traits.push('Balanced energy');

    if (brightZ > 0.55) traits.push('Bright tone');
    else if (brightZ < -0.55) traits.push('Warm / mellow tone');

    if (pitchVarZ > 0.55) traits.push('Expressive pitch');
    else if (pitchVarZ < -0.55) traits.push('Steady cadence');
  }
  return traits;
}

export async function predictEmotion(audioBuffer) {
  const model = await loadModel();
  if (!model?.samples?.length) {
    throw new Error('The voice model is not trained yet. Run npm run train:model from the project folder.');
  }
  const input = extractFeatures(audioBuffer);
  if (model.samples[0].features.length !== input.length) {
    throw new Error('Voice model format mismatch. Run npm run train:model to refresh.');
  }

  const distances = model.samples.map(item => {
    let sumSq = 0;
    for (let i = 0; i < input.length; i++) {
      const diff = (item.features[i] - input[i]) / (model.scales[i] || 1);
      sumSq += diff * diff;
    }
    return { emotion: item.emotion, distance: Math.sqrt(sumSq) };
  });
  distances.sort((a, b) => a.distance - b.distance);

  const k = Math.min(model.neighbors || 15, distances.length);
  const scores = new Map();
  for (let i = 0; i < k; i++) {
    const item = distances[i];
    const weight = model.version >= 2
      ? 1 / (item.distance * item.distance + 0.25)
      : 1 / (item.distance + 0.05);
    scores.set(item.emotion, (scores.get(item.emotion) || 0) + weight);
  }

  const total = [...scores.values()].reduce((sum, n) => sum + n, 0) || 1;
  const breakdown = [...scores]
    .sort((a, b) => b[1] - a[1])
    .map(([emotion, score]) => ({
      emotion,
      percent: Math.round((score / total) * 100)
    }));

  const primary = breakdown[0] || { emotion: 'Neutral', percent: 100 };
  const secondary = breakdown[1] || null;

  return {
    emotion: primary.emotion,
    confidence: primary.percent,
    secondaryEmotion: secondary?.emotion || null,
    secondaryConfidence: secondary?.percent || 0,
    breakdown: breakdown.slice(0, 4),
    traits: describeVoiceTraits(input, model.means, model.scales),
    modelVersion: model.version || 1,
    metrics: model.metrics || null,
    sampleCount: model.samples.length
  };
}
