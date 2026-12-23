#!/usr/bin/env node
/**
 * Cross-verify that the Emscripten C++17 WebAssembly build matches the native
 * g++ C++17 binary output identically on `engine/sample_data.csv`.
 */

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

const [, , wasmJsPath, nativeJsonPath, sampleCsvPath] = process.argv;
if (!wasmJsPath || !nativeJsonPath || !sampleCsvPath) {
  console.error('Usage: node scripts/verify_wasm.mjs <wasm_js> <native_json> <sample_csv>');
  process.exit(1);
}

const createQuantLensEngine = require(path.resolve(wasmJsPath));
const nativeOut = JSON.parse(fs.readFileSync(nativeJsonPath, 'utf8'));
const sampleCsv = fs.readFileSync(sampleCsvPath, 'utf8');

const engine = await createQuantLensEngine();
const wasmRaw = engine.analyzeCsv(sampleCsv, 20, 2.5);
const wasmOut = JSON.parse(wasmRaw);

if (wasmOut.error) {
  console.error('WASM returned unexpected error:', wasmOut.error);
  process.exit(1);
}

function assertClose(label, a, b, tol = 1e-6) {
  if (a === null && b === null) return;
  if (typeof a !== 'number' || typeof b !== 'number' || Math.abs(a - b) > tol) {
    throw new Error(`Mismatch for ${label}: wasm=${a} vs native=${b}`);
  }
}

for (const key of Object.keys(nativeOut.summary)) {
  assertClose(`summary.${key}`, wasmOut.summary[key], nativeOut.summary[key]);
}

if (wasmOut.series.length !== nativeOut.series.length) {
  throw new Error(`Series length mismatch: ${wasmOut.series.length} vs ${nativeOut.series.length}`);
}

for (let i = 0; i < nativeOut.series.length; i++) {
  const w = wasmOut.series[i];
  const n = nativeOut.series[i];
  if (w.timestamp !== n.timestamp || w.is_anomaly !== n.is_anomaly) {
    throw new Error(`Point ${i} metadata mismatch: ${JSON.stringify(w)} vs ${JSON.stringify(n)}`);
  }
  for (const field of ['value', 'daily_return_pct', 'rolling_mean', 'upper_band', 'lower_band', 'z_score']) {
    assertClose(`series[${i}].${field}`, w[field], n[field]);
  }
}

if (wasmOut.anomalies.length !== nativeOut.anomalies.length) {
  throw new Error(`Anomalies length mismatch: ${wasmOut.anomalies.length} vs ${nativeOut.anomalies.length}`);
}

// Verify clean JSON error handling on invalid inputs
const errResult = JSON.parse(engine.analyzeCsv(sampleCsv, 1, 2.5));
if (!errResult.error) {
  throw new Error('Expected error JSON for invalid window=1');
}

console.log(
  `[PASS] C++17 WASM matches native C++17 output across ${wasmOut.series.length} points & ${wasmOut.anomalies.length} anomalies (wasm compute=${wasmOut.execution_time_ms}ms)`
);
