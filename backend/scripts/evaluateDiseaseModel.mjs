#!/usr/bin/env node
/**
 * Reproducible Disease Detection Evaluation Script (R2 Requirement 4)
 *
 * Computes Accuracy, Precision, Recall, F1-score, and Confusion Matrix
 * on a strictly separate labelled TEST dataset (never uses Gemini's
 * returned confidence score as model accuracy).
 *
 * Usage:
 *   node backend/scripts/evaluateDiseaseModel.mjs --manifest path/to/test-manifest.json --api http://localhost:5000
 *   node backend/scripts/evaluateDiseaseModel.mjs --self-test
 */

import fs from 'fs';
import path from 'path';

export function computeEvaluationMetrics(records) {
  if (!Array.isArray(records) || records.length === 0) {
    throw new Error('Evaluation requires at least one labelled test record.');
  }

  for (const rec of records) {
    if (rec.split && String(rec.split).toLowerCase() !== 'test') {
      throw new Error(`Dataset leakage guard: found non-test split "${rec.split}". Training and test sets must remain separate.`);
    }
  }

  const labels = Array.from(
    new Set(records.flatMap((r) => [String(r.trueLabel).trim(), String(r.predictedLabel).trim()]))
  ).sort();

  const matrix = {};
  for (const t of labels) {
    matrix[t] = {};
    for (const p of labels) {
      matrix[t][p] = 0;
    }
  }

  let correct = 0;
  for (const r of records) {
    const t = String(r.trueLabel).trim();
    const p = String(r.predictedLabel).trim();
    matrix[t][p] += 1;
    if (t === p) correct += 1;
  }

  const accuracy = correct / records.length;
  const perClass = {};
  let f1Sum = 0;

  for (const label of labels) {
    const tp = matrix[label][label];
    let fp = 0;
    let fn = 0;
    for (const other of labels) {
      if (other !== label) {
        fp += matrix[other][label];
        fn += matrix[label][other];
      }
    }
    const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
    const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
    const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
    perClass[label] = {
      support: tp + fn,
      precision: Number(precision.toFixed(4)),
      recall: Number(recall.toFixed(4)),
      f1: Number(f1.toFixed(4)),
    };
    f1Sum += f1;
  }

  return {
    totalSamples: records.length,
    correctPredictions: correct,
    accuracy: Number(accuracy.toFixed(4)),
    meets85PercentTarget: accuracy >= 0.85,
    macroF1: Number((f1Sum / labels.length).toFixed(4)),
    labels,
    perClass,
    confusionMatrix: matrix,
  };
}

async function runManifestEvaluation(manifestPath, apiBaseUrl) {
  const raw = fs.readFileSync(manifestPath, 'utf-8');
  const manifest = JSON.parse(raw);
  if (!Array.isArray(manifest) || manifest.length === 0) {
    throw new Error('Test manifest must be a non-empty JSON array.');
  }

  const records = [];
  for (const entry of manifest) {
    if (entry.split && String(entry.split).toLowerCase() !== 'test') {
      throw new Error(`Refusing non-test entry "${entry.imagePath}" (split=${entry.split}).`);
    }
    const imgPath = path.resolve(path.dirname(manifestPath), entry.imagePath);
    const buf = fs.readFileSync(imgPath);
    const ext = path.extname(imgPath).toLowerCase();
    const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
    const fd = new FormData();
    fd.append('image', new Blob([buf], { type: mime }), path.basename(imgPath));

    const res = await fetch(`${apiBaseUrl.replace(/\/$/, '')}/api/ai/disease-detection`, {
      method: 'POST',
      body: fd,
    });
    if (!res.ok) {
      throw new Error(`API returned HTTP ${res.status} for ${entry.imagePath}`);
    }
    const json = await res.json();
    records.push({
      imagePath: entry.imagePath,
      split: entry.split || 'test',
      trueLabel: entry.trueLabel,
      predictedLabel: json.unclear ? 'Unclear' : json.disease,
    });
  }

  return computeEvaluationMetrics(records);
}

const args = process.argv.slice(2);
if (args.includes('--self-test')) {
  const syntheticCheck = [
    { split: 'test', trueLabel: 'Rice Blast', predictedLabel: 'Rice Blast' },
    { split: 'test', trueLabel: 'Rice Blast', predictedLabel: 'Rice Blast' },
    { split: 'test', trueLabel: 'Healthy', predictedLabel: 'Healthy' },
    { split: 'test', trueLabel: 'Healthy', predictedLabel: 'Rice Blast' },
  ];
  const metrics = computeEvaluationMetrics(syntheticCheck);
  console.log('Metric math self-test (synthetic unit check, NOT real dataset accuracy):');
  console.log(JSON.stringify(metrics, null, 2));
} else {
  const mIdx = args.indexOf('--manifest');
  const aIdx = args.indexOf('--api');
  const manifestPath = mIdx !== -1 ? args[mIdx + 1] : null;
  const apiUrl = aIdx !== -1 ? args[aIdx + 1] : 'http://localhost:5000';

  if (!manifestPath) {
    console.log(
      'No labelled test dataset manifest provided.\n' +
        'Kisan Alert currently uses zero-shot Gemini Vision and does not ship a validated labelled disease dataset.\n' +
        'Provide a separate test manifest with --manifest <path> to evaluate real test-set accuracy, or run --self-test to verify metric calculation.'
    );
    process.exit(0);
  }

  runManifestEvaluation(manifestPath, apiUrl)
    .then((report) => {
      console.log(JSON.stringify(report, null, 2));
    })
    .catch((err) => {
      console.error('Evaluation failed:', err.message);
      process.exit(1);
    });
}
