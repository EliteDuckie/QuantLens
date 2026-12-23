(() => {
  'use strict';

  const STORAGE_KEY_RUNS = 'quantlens_demo_runs_v1';
  const STORAGE_KEY_NEXT_ID = 'quantlens_demo_next_id_v1';
  const MAX_LOCAL_RUNS = 25;

  let wasmModule = null;
  let wasmInitPromise = null;
  let engineKind = 'js'; // 'wasm' | 'js'

  function loadScriptOnce(src) {
    return new Promise((resolve, reject) => {
      if (typeof window.createQuantLensEngine === 'function') {
        resolve();
        return;
      }
      const existing = document.querySelector(`script[data-quantlens-wasm="${src}"]`);
      if (existing) {
        existing.addEventListener('load', () => resolve(), { once: true });
        existing.addEventListener('error', () => reject(new Error('Failed to load WASM loader script')), { once: true });
        return;
      }
      const script = document.createElement('script');
      script.src = src;
      script.async = true;
      script.dataset.quantlensWasm = src;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error(`Unable to load ${src}`));
      document.head.appendChild(script);
    });
  }

  async function init() {
    if (wasmInitPromise) {
      return wasmInitPromise;
    }

    wasmInitPromise = (async () => {
      try {
        // Probe first to avoid noisy errors when running locally without a compiled WASM bundle
        if (window.location.protocol.startsWith('http')) {
          const probe = await fetch('./wasm/quant_engine.js', { method: 'HEAD' });
          if (!probe.ok) {
            engineKind = 'js';
            return getEngineInfo();
          }
        }

        await loadScriptOnce('./wasm/quant_engine.js');
        if (typeof window.createQuantLensEngine !== 'function') {
          engineKind = 'js';
          return getEngineInfo();
        }

        wasmModule = await window.createQuantLensEngine({
          locateFile: (file) => `./wasm/${file}`,
        });

        if (wasmModule && typeof wasmModule.analyzeCsv === 'function') {
          engineKind = 'wasm';
        } else {
          wasmModule = null;
          engineKind = 'js';
        }
      } catch {
        wasmModule = null;
        engineKind = 'js';
      }
      return getEngineInfo();
    })();

    return wasmInitPromise;
  }

  function getEngineInfo() {
    return {
      ready: true,
      kind: engineKind,
      label: engineKind === 'wasm' ? 'C++17 WASM' : 'Browser JS Engine',
      isWasm: engineKind === 'wasm',
    };
  }

  // --- CSV Parsing & Normalization (mirrors backend/app/fetcher.py) ---

  function splitCsvLine(line) {
    const cells = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        cells.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    cells.push(current.trim());
    return cells;
  }

  function parseFlexibleDate(raw) {
    const cleaned = String(raw || '').trim();
    if (!cleaned) return null;

    // YYYY-MM-DD or ISO timestamp
    let m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s](\d{2}:\d{2}:\d{2}))?/.exec(cleaned);
    if (m) {
      const yyyy = Number(m[1]);
      const mm = Number(m[2]);
      const dd = Number(m[3]);
      if (mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31) {
        const pad2 = (n) => String(n).padStart(2, '0');
        const datePart = `${yyyy}-${pad2(mm)}-${pad2(dd)}`;
        const iso = m[4] ? `${datePart}T${m[4]}Z` : `${datePart}T00:00:00Z`;
        const ms = Date.parse(iso);
        if (Number.isFinite(ms)) {
          return { sortMs: ms, label: m[4] ? `${datePart} ${m[4]}` : datePart };
        }
      }
    }

    // MM/DD/YYYY
    m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(cleaned);
    if (m) {
      const mm = Number(m[1]);
      const dd = Number(m[2]);
      const yyyy = Number(m[3]);
      if (mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31) {
        const pad2 = (n) => String(n).padStart(2, '0');
        const datePart = `${yyyy}-${pad2(mm)}-${pad2(dd)}`;
        const ms = Date.parse(`${datePart}T00:00:00Z`);
        if (Number.isFinite(ms)) {
          return { sortMs: ms, label: datePart };
        }
      }
    }

    const fallbackMs = Date.parse(cleaned);
    if (Number.isFinite(fallbackMs)) {
      return { sortMs: fallbackMs, label: cleaned };
    }
    return null;
  }

  function parseAndNormalizeCsv(csvText) {
    const cleanedText = String(csvText || '').replace(/^\uFEFF/, '');
    const lines = cleanedText.split(/\r?\n/);

    let tsCol = 0;
    let valCol = 1;
    let headerChecked = false;
    const dedup = new Map();

    const tsCandidates = new Set(['timestamp', 'date', 'datetime', 'time', 'ts']);
    const valCandidates = new Set(['value', 'close', 'adj close', 'price', 'close_value']);

    for (let idx = 0; idx < lines.length; idx++) {
      const rawLine = lines[idx].trim();
      if (!rawLine) continue;

      const row = splitCsvLine(rawLine);
      if (row.every((c) => !c)) continue;

      if (!headerChecked) {
        headerChecked = true;
        const lower = row.map((c) => c.toLowerCase());
        const foundTs = lower.findIndex((c) => tsCandidates.has(c));
        const foundVal = lower.findIndex((c) => valCandidates.has(c));

        if (foundTs >= 0 && foundVal >= 0) {
          tsCol = foundTs;
          valCol = foundVal;
          continue;
        }

        if (row.length >= 2 && !Number.isFinite(Number(row[1]))) {
          continue;
        }
      }

      if (row.length <= Math.max(tsCol, valCol)) {
        throw new Error(
          `Malformed CSV at line ${idx + 1}: expected at least ${Math.max(tsCol, valCol) + 1} columns.`
        );
      }

      const rawTs = row[tsCol];
      const rawVal = row[valCol];
      if (!rawTs || !rawVal) {
        throw new Error(`Missing timestamp or value at CSV line ${idx + 1}.`);
      }

      const parsedDate = parseFlexibleDate(rawTs);
      if (!parsedDate) {
        throw new Error(`Invalid timestamp '${rawTs}' at CSV line ${idx + 1}.`);
      }

      const num = Number(rawVal);
      if (!Number.isFinite(num)) {
        throw new Error(`Invalid numeric value '${rawVal}' at CSV line ${idx + 1}.`);
      }

      dedup.set(parsedDate.label, {
        timestamp: parsedDate.label,
        sortMs: parsedDate.sortMs,
        value: num,
      });
    }

    const points = Array.from(dedup.values())
      .sort((a, b) => a.sortMs - b.sortMs)
      .map(({ timestamp, value }) => ({ timestamp, value }));

    if (points.length < 2) {
      throw new Error('CSV must contain at least 2 valid data rows.');
    }

    return {
      points,
      canonicalCsv: pointsToCanonicalCsv(points),
    };
  }

  function pointsToCanonicalCsv(points) {
    const out = ['timestamp,value'];
    for (let i = 0; i < points.length; i++) {
      const pt = points[i];
      out.push(`${pt.timestamp},${Number(pt.value).toFixed(8)}`);
    }
    return out.join('\n');
  }

  // --- Exact 1-to-1 JS Fallback of engine/main.cpp (used only if WASM bundle isn't present) ---

  function analyzePointsJs(points, windowSize, zThreshold) {
    const start = performance.now();
    const n = points.length;
    const w = Math.max(2, Number(windowSize) || 20);
    const zThresh = Number(zThreshold) || 2.5;

    let sum = 0;
    let minVal = Infinity;
    let maxVal = -Infinity;
    let runningPeak = points[0].value;
    let maxDrawdownPct = 0;

    for (let i = 0; i < n; i++) {
      const v = points[i].value;
      sum += v;
      if (v < minVal) minVal = v;
      if (v > maxVal) maxVal = v;
      if (v > runningPeak) {
        runningPeak = v;
      } else if (runningPeak > 0) {
        const dd = ((runningPeak - v) / runningPeak) * 100.0;
        if (dd > maxDrawdownPct) maxDrawdownPct = dd;
      }
    }

    const mean = sum / n;
    let sqDiffSum = 0;
    const tMean = (n - 1) / 2.0;
    let covTy = 0;
    let varT = 0;

    for (let i = 0; i < n; i++) {
      const dy = points[i].value - mean;
      sqDiffSum += dy * dy;
      const dt = i - tMean;
      covTy += dt * dy;
      varT += dt * dt;
    }

    let stdDev = 0;
    let regSlope = 0;
    let regIntercept = points[0].value;
    if (n > 1) {
      stdDev = Math.sqrt(sqDiffSum / (n - 1));
      regSlope = covTy / varT;
      regIntercept = mean - regSlope * tMean;
    }

    const series = [];
    const anomalies = [];
    let rollingSum = 0;
    let anomalyCount = 0;

    for (let i = 0; i < n; i++) {
      const val = points[i].value;
      let dailyReturnPct = null;
      if (i > 0 && Math.abs(points[i - 1].value) > 1e-12) {
        dailyReturnPct = ((val - points[i - 1].value) / points[i - 1].value) * 100.0;
      }

      rollingSum += val;
      if (i >= w) {
        rollingSum -= points[i - w].value;
      }

      let rollingMean = null;
      let upperBand = null;
      let lowerBand = null;
      let zScore = null;
      let isAnomaly = false;

      if (i + 1 >= w) {
        rollingMean = rollingSum / w;
        let rSqDiff = 0;
        for (let j = i + 1 - w; j <= i; j++) {
          const diff = points[j].value - rollingMean;
          rSqDiff += diff * diff;
        }
        const rStd = Math.sqrt(rSqDiff / (w - 1));
        upperBand = rollingMean + 2.0 * rStd;
        lowerBand = rollingMean - 2.0 * rStd;
        zScore = rStd > 1e-12 ? (val - rollingMean) / rStd : 0.0;
        if (Math.abs(zScore) >= zThresh) {
          isAnomaly = true;
          anomalyCount++;
        }
      }

      const pt = {
        timestamp: points[i].timestamp,
        value: val,
        daily_return_pct: dailyReturnPct,
        rolling_mean: rollingMean,
        upper_band: upperBand,
        lower_band: lowerBand,
        z_score: zScore,
        is_anomaly: isAnomaly,
      };
      series.push(pt);
      if (isAnomaly) anomalies.push(pt);
    }

    const executionTimeMs = Math.max(0.001, performance.now() - start);

    return {
      summary: {
        count: n,
        window: w,
        z_threshold: zThresh,
        mean,
        std_dev: stdDev,
        min: minVal,
        max: maxVal,
        max_drawdown_pct: maxDrawdownPct,
        regression_slope: regSlope,
        regression_intercept: regIntercept,
        anomaly_count: anomalyCount,
      },
      execution_time_ms: Number(executionTimeMs.toFixed(4)),
      series,
      anomalies,
      engine_kind: 'js',
    };
  }

  async function analyzePoints(points, windowSize, zThreshold) {
    await init();
    if (!Array.isArray(points) || points.length < 2) {
      throw new Error('Dataset must contain at least 2 valid observations.');
    }

    if (wasmModule && engineKind === 'wasm') {
      const canonicalCsv = pointsToCanonicalCsv(points);
      const rawJson = wasmModule.analyzeCsv(canonicalCsv, Number(windowSize), Number(zThreshold));
      let parsed;
      try {
        parsed = JSON.parse(rawJson);
      } catch {
        throw new Error('C++17 WASM engine returned malformed JSON.');
      }
      if (parsed.error) {
        throw new Error(parsed.error);
      }
      return {
        ...parsed,
        engine_kind: 'wasm',
      };
    }

    return analyzePointsJs(points, windowSize, zThreshold);
  }

  async function analyzeCsvText(csvText, windowSize, zThreshold) {
    const { points } = parseAndNormalizeCsv(csvText);
    const result = await analyzePoints(points, windowSize, zThreshold);
    return {
      ...result,
      points,
    };
  }

  // --- localStorage Past Runs Persistence (Browser Demo Mode) ---

  function readStoredRuns() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY_RUNS) || '[]');
      return Array.isArray(raw) ? raw : [];
    } catch {
      return [];
    }
  }

  function writeStoredRuns(runs) {
    let list = runs.slice(0, MAX_LOCAL_RUNS);
    while (list.length > 0) {
      try {
        localStorage.setItem(STORAGE_KEY_RUNS, JSON.stringify(list));
        return list;
      } catch {
        // Evict oldest runs if localStorage quota is exceeded
        list = list.slice(0, list.length - 1);
      }
    }
    try {
      localStorage.setItem(STORAGE_KEY_RUNS, '[]');
    } catch {
      // Ignore storage errors in restricted private browsing modes
    }
    return [];
  }

  function allocateRunId(existingRuns) {
    let nextId = Number(localStorage.getItem(STORAGE_KEY_NEXT_ID) || '0');
    const maxExisting = existingRuns.reduce((max, r) => Math.max(max, Number(r.id) || 0), 0);
    nextId = Math.max(nextId, maxExisting) + 1;
    try {
      localStorage.setItem(STORAGE_KEY_NEXT_ID, String(nextId));
    } catch {
      // Ignore storage errors
    }
    return nextId;
  }

  const localStore = {
    listRuns() {
      return readStoredRuns().map((r) => ({
        id: r.id,
        dataset_id: r.dataset_id,
        source_type: r.source_type,
        symbol: r.symbol,
        window_size: r.window_size,
        z_threshold: r.z_threshold,
        execution_time_ms: r.execution_time_ms,
        anomaly_count: r.summary?.anomaly_count ?? (r.anomalies?.length || 0),
        summary: r.summary,
        created_at: r.created_at,
      }));
    },

    saveRun(payload, pricePoints) {
      const existing = readStoredRuns();
      const id = allocateRunId(existing);
      const createdAt = new Date().toISOString();

      const storedRecord = {
        id,
        run_id: id,
        dataset_id: id,
        source_type: payload.source_type,
        symbol: payload.symbol,
        fallback_used: Boolean(payload.fallback_used),
        fallback_reason: payload.fallback_reason || null,
        window_size: payload.window_size,
        z_threshold: payload.z_threshold,
        execution_time_ms: payload.execution_time_ms,
        created_at: createdAt,
        summary: payload.summary,
        anomalies: (payload.anomalies || []).map((a) => ({
          timestamp: a.timestamp,
          value: a.value,
          pct_return: a.daily_return_pct ?? a.pct_return ?? null,
          z_score: a.z_score,
        })),
        price_points: (pricePoints || []).map((p) => ({
          timestamp: p.timestamp,
          value: p.value,
        })),
      };

      writeStoredRuns([storedRecord, ...existing]);
      return {
        ...payload,
        run_id: id,
        dataset_id: id,
        created_at: createdAt,
      };
    },

    getRun(runId) {
      const found = readStoredRuns().find((r) => Number(r.id) === Number(runId));
      return found || null;
    },

    deleteRun(runId) {
      const filtered = readStoredRuns().filter((r) => Number(r.id) !== Number(runId));
      writeStoredRuns(filtered);
      return true;
    },
  };

  window.QuantLensLocalEngine = {
    init,
    getEngineInfo,
    parseAndNormalizeCsv,
    analyzePoints,
    analyzeCsvText,
    store: localStore,
  };
})();
