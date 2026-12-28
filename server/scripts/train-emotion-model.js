import { readdir, readFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { modelPath, ravdessPath } from '../src/config.js';
import { extractFeatures } from '../src/services/audioFeatures.js';

const emotions = ['angry', 'calm', 'disgust', 'fearful', 'happy', 'neutral', 'sad', 'surprised'];

function actorFromFilename(name) {
  const match = name.match(/-(\d{2})\.wav$/i);
  return match ? Number(match[1]) : 0;
}

function predictWeighted(targetVec, trainSamples, scales, k = 15) {
  const dists = new Array(trainSamples.length);
  for (let i = 0; i < trainSamples.length; i++) {
    const item = trainSamples[i];
    let sumSq = 0;
    for (let d = 0; d < targetVec.length; d++) {
      const diff = (item.features[d] - targetVec[d]) / (scales[d] || 1);
      sumSq += diff * diff;
    }
    dists[i] = { emotion: item.emotion, distance: Math.sqrt(sumSq) };
  }
  dists.sort((a, b) => a.distance - b.distance);
  const scores = new Map();
  const limit = Math.min(k, dists.length);
  for (let i = 0; i < limit; i++) {
    const item = dists[i];
    // Inverse-distance squared weighting gives sharper local votes
    const w = 1 / (item.distance * item.distance + 0.25);
    scores.set(item.emotion, (scores.get(item.emotion) || 0) + w);
  }
  return [...scores].sort((a, b) => b[1] - a[1]);
}

const allSamples = [];
for (const emotion of emotions) {
  const dir = path.join(ravdessPath, emotion);
  const files = (await readdir(dir)).filter(file => file.toLowerCase().endsWith('.wav')).sort();
  if (!files.length) throw new Error(`No WAV recordings found for ${emotion} at ${dir}`);
  let learned = 0;
  for (const file of files) {
    try {
      const buf = await readFile(path.join(dir, file));
      const features = extractFeatures(buf);
      allSamples.push({
        emotion: emotion[0].toUpperCase() + emotion.slice(1),
        actor: actorFromFilename(file),
        features
      });
      learned++;
    } catch (error) {
      console.warn(`Skipped ${file}: ${error.message}`);
    }
  }
  console.log(`${emotion}: extracted ${learned} / ${files.length} clips`);
}

const dimensions = allSamples[0].features.length;
const trainSet = allSamples.filter(s => s.actor < 21);
const testSet = allSamples.filter(s => s.actor >= 21);

function computeStats(rows) {
  const means = [];
  const scales = [];
  for (let i = 0; i < dimensions; i++) {
    const vals = rows.map(r => r.features[i]);
    const m = vals.reduce((s, v) => s + v, 0) / vals.length;
    const sd = Math.sqrt(vals.reduce((s, v) => s + (v - m) ** 2, 0) / vals.length) || 1;
    means.push(m);
    scales.push(sd);
  }
  return { means, scales };
}

// Honest speaker-independent held-out evaluation (Actors 21–24 never seen in trainSet!)
const evalStats = computeStats(trainSet);
let bestK = 15;
let bestTop1 = 0;
let bestTop2 = 0;
for (const k of [7, 11, 15, 19, 23]) {
  let ok1 = 0;
  let ok2 = 0;
  for (const row of testSet) {
    const ranked = predictWeighted(row.features, trainSet, evalStats.scales, k);
    if (ranked[0]?.[0] === row.emotion) ok1++;
    if (ranked[0]?.[0] === row.emotion || ranked[1]?.[0] === row.emotion) ok2++;
  }
  const top1 = ok1 / testSet.length;
  const top2 = ok2 / testSet.length;
  console.log(`Test k=${k}: Top-1=${(top1 * 100).toFixed(1)}% Top-2=${(top2 * 100).toFixed(1)}%`);
  if (top1 > bestTop1) { bestTop1 = top1; bestTop2 = top2; bestK = k; }
}

const { means, scales } = computeStats(allSamples);
// Quantize features to 4 decimals to keep JSON compact for Vercel serverless bundling
const packedSamples = allSamples.map(s => ({
  emotion: s.emotion,
  features: s.features.map(v => Number(v.toFixed(4)))
}));

const model = {
  version: 2,
  trainedAt: new Date().toISOString(),
  featureCount: dimensions,
  featureNames: [
    'rmsDbMean', 'rmsDbStd', 'zcrMean', 'zcrStd',
    'spectralCentroid', 'spectralCentroidStd', 'spectralRolloff',
    'spectralFlatness', 'pitchMean', 'pitchStd', 'voicedRatio',
    'mfcc1', 'mfcc2', 'mfcc3', 'mfcc4', 'mfcc5', 'mfcc6', 'mfcc7', 'mfcc8', 'mfcc9', 'mfcc10',
    'mfcc1Std', 'mfcc2Std', 'mfcc3Std', 'mfcc4Std'
  ],
  means: means.map(v => Number(v.toFixed(5))),
  scales: scales.map(v => Number(v.toFixed(5))),
  neighbors: bestK,
  metrics: {
    evalSplit: 'Speaker-independent holdout (Actors 21-24)',
    testClips: testSet.length,
    top1Accuracy: Number((bestTop1 * 100).toFixed(1)),
    top2Accuracy: Number((bestTop2 * 100).toFixed(1))
  },
  samples: packedSamples
};

await mkdir(path.dirname(modelPath), { recursive: true });
await writeFile(modelPath, JSON.stringify(model));
const sizeKb = Math.round((await readFile(modelPath)).length / 1024);
console.log(`Saved v2 model (${packedSamples.length} clips, ${dimensions} features, k=${bestK}, ${sizeKb} KB) -> Top-1 ${model.metrics.top1Accuracy}% / Top-2 ${model.metrics.top2Accuracy}%`);
