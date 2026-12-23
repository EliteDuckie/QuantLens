(() => {
  'use strict';

  const PERIOD_TRADING_DAYS = {
    '1mo': 22,
    '3mo': 63,
    '6mo': 126,
    '1y': 252,
    '2y': 504,
  };

  // Deterministic PRNG (Mulberry32) so bundled fallback curves are reproducible
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function next() {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function nextGaussian(rng) {
    const u1 = Math.max(1e-7, rng());
    const u2 = rng();
    return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
  }

  function generateTradingDates(count, endDateStr = '2026-12-18') {
    const dates = [];
    const end = new Date(`${endDateStr}T00:00:00Z`);
    const cursor = new Date(end.getTime());
    while (dates.length < count) {
      const day = cursor.getUTCDay();
      if (day !== 0 && day !== 6) {
        dates.push(cursor.toISOString().slice(0, 10));
      }
      cursor.setUTCDate(cursor.getUTCDate() - 1);
    }
    return dates.reverse();
  }

  // Calibrated 2-year demo profiles for quick/recommended tickers when no live CI snapshot is present
  const BUNDLED_PROFILES = {
    NVDA: {
      name: 'NVIDIA Corporation',
      type: 'Equity',
      seed: 1011,
      startPrice: 92.5,
      drift: 0.0011,
      vol: 0.023,
      shocks: { 88: 0.115, 194: -0.108, 312: 0.128, 418: -0.118, 474: 0.104 },
    },
    AAPL: {
      name: 'Apple Inc.',
      type: 'Equity',
      seed: 2022,
      startPrice: 184.0,
      drift: 0.00055,
      vol: 0.013,
      shocks: { 110: -0.068, 240: 0.072, 392: -0.064, 466: 0.069 },
    },
    SPY: {
      name: 'SPDR S&P 500 ETF Trust',
      type: 'ETF',
      seed: 3033,
      startPrice: 495.0,
      drift: 0.00045,
      vol: 0.0085,
      shocks: { 142: -0.044, 286: -0.048, 412: 0.042, 480: -0.041 },
    },
    MSFT: {
      name: 'Microsoft Corporation',
      type: 'Equity',
      seed: 4044,
      startPrice: 382.0,
      drift: 0.0005,
      vol: 0.014,
      shocks: { 96: 0.071, 260: -0.074, 405: 0.068, 468: -0.066 },
    },
    TSLA: {
      name: 'Tesla, Inc.',
      type: 'Equity',
      seed: 5055,
      startPrice: 215.0,
      drift: 0.00075,
      vol: 0.032,
      shocks: { 74: -0.142, 185: 0.158, 330: -0.136, 438: 0.148, 482: -0.125 },
    },
    AMZN: {
      name: 'Amazon.com, Inc.',
      type: 'Equity',
      seed: 6066,
      startPrice: 168.0,
      drift: 0.00065,
      vol: 0.017,
      shocks: { 130: 0.088, 275: -0.082, 422: 0.091, 476: -0.079 },
    },
    GOOGL: {
      name: 'Alphabet Inc. (Class A)',
      type: 'Equity',
      seed: 7077,
      startPrice: 146.0,
      drift: 0.0006,
      vol: 0.016,
      shocks: { 104: -0.078, 252: 0.084, 398: -0.075, 470: 0.081 },
    },
    QQQ: {
      name: 'Invesco QQQ Trust (Nasdaq-100)',
      type: 'ETF',
      seed: 8088,
      startPrice: 425.0,
      drift: 0.0006,
      vol: 0.0115,
      shocks: { 142: -0.055, 286: -0.059, 412: 0.052, 480: -0.051 },
    },
    META: {
      name: 'Meta Platforms, Inc.',
      type: 'Equity',
      seed: 9099,
      startPrice: 440.0,
      drift: 0.0008,
      vol: 0.021,
      shocks: { 118: 0.112, 268: -0.104, 414: 0.098, 472: -0.094 },
    },
    AMD: {
      name: 'Advanced Micro Devices, Inc.',
      type: 'Equity',
      seed: 1110,
      startPrice: 142.0,
      drift: 0.0005,
      vol: 0.026,
      shocks: { 92: -0.118, 224: 0.124, 386: -0.114, 464: 0.116 },
    },
    'BTC-USD': {
      name: 'Bitcoin USD',
      type: 'Crypto',
      seed: 1212,
      startPrice: 58000.0,
      drift: 0.0012,
      vol: 0.031,
      shocks: { 102: 0.145, 248: -0.152, 396: 0.138, 470: -0.134 },
    },
    'ETH-USD': {
      name: 'Ethereum USD',
      type: 'Crypto',
      seed: 1313,
      startPrice: 2850.0,
      drift: 0.0008,
      vol: 0.036,
      shocks: { 108: -0.158, 255: 0.162, 404: -0.144, 474: 0.149 },
    },
  };

  const generatedCache = new Map();
  let liveSnapshot = null;
  let snapshotLoadPromise = null;

  function buildBundledSeries(symbol) {
    if (generatedCache.has(symbol)) {
      return generatedCache.get(symbol);
    }
    const profile = BUNDLED_PROFILES[symbol];
    if (!profile) return null;

    const dates = generateTradingDates(504);
    const rng = mulberry32(profile.seed);
    const points = [];
    let price = profile.startPrice;

    for (let i = 0; i < dates.length; i++) {
      if (i > 0) {
        const shock = profile.shocks[i] || 0;
        const ret = profile.drift + profile.vol * nextGaussian(rng) + shock;
        price = Math.max(1.0, price * Math.exp(ret));
      }
      points.push({
        timestamp: dates[i],
        value: Number(price.toFixed(2)),
      });
    }

    generatedCache.set(symbol, points);
    return points;
  }

  async function loadLiveSnapshot() {
    if (snapshotLoadPromise) return snapshotLoadPromise;

    snapshotLoadPromise = (async () => {
      try {
        if (!window.location.protocol.startsWith('http')) {
          return null;
        }
        const res = await fetch('./demoMarketData.json', { cache: 'no-cache' });
        if (!res.ok) return null;
        const json = await res.json();
        if (json && json.tickers && typeof json.tickers === 'object') {
          liveSnapshot = json;
          return liveSnapshot;
        }
      } catch {
        // Silently fall back to built-in deterministic datasets
      }
      return null;
    })();

    return snapshotLoadPromise;
  }

  function sliceByPeriod(points, period) {
    const count = PERIOD_TRADING_DAYS[String(period || '6mo').toLowerCase()] || 126;
    if (points.length <= count) return points.slice();
    return points.slice(points.length - count);
  }

  function getSnapshotMeta() {
    if (liveSnapshot && liveSnapshot.generated_at) {
      const symbols = Object.keys(liveSnapshot.tickers || {});
      return {
        hasRealSnapshot: symbols.length > 0,
        generatedAt: liveSnapshot.generated_at,
        source: liveSnapshot.source || 'Yahoo Finance',
        symbols,
      };
    }
    return {
      hasRealSnapshot: false,
      generatedAt: null,
      source: 'Built-in Demo Datasets',
      symbols: Object.keys(BUNDLED_PROFILES),
    };
  }

  async function getTickerDataset(rawSymbol, period = '6mo') {
    await loadLiveSnapshot();
    const symbol = String(rawSymbol || '').trim().toUpperCase();

    // 1. Prefer real historical market snapshot generated at GitHub Pages deploy time
    if (liveSnapshot?.tickers?.[symbol]?.points?.length >= 2) {
      const rawPoints = liveSnapshot.tickers[symbol].points.map(([timestamp, value]) => ({
        timestamp,
        value: Number(value),
      }));
      return {
        symbol,
        source_type: 'ticker',
        points: sliceByPeriod(rawPoints, period),
        isRealSnapshot: true,
        snapshotDate: liveSnapshot.generated_at || null,
        fallback_used: false,
        fallback_reason: null,
      };
    }

    // 2. Built-in calibrated multi-year demo dataset for popular symbols
    const bundled = buildBundledSeries(symbol);
    if (bundled) {
      return {
        symbol,
        source_type: 'ticker',
        points: sliceByPeriod(bundled, period),
        isRealSnapshot: false,
        snapshotDate: null,
        fallback_used: false,
        fallback_reason: null,
      };
    }

    // 3. Fallback to built-in 120-day sample_data.csv for any unlisted symbol
    if (window.QUANTLENS_SAMPLE_CSV && window.QuantLensLocalEngine) {
      const parsed = window.QuantLensLocalEngine.parseAndNormalizeCsv(window.QUANTLENS_SAMPLE_CSV);
      return {
        symbol: `${symbol} (sample dataset)`,
        source_type: 'local_csv',
        points: parsed.points,
        isRealSnapshot: false,
        snapshotDate: null,
        fallback_used: true,
        fallback_reason: `${symbol} is not in the static browser snapshot; connect a local FastAPI backend for live Yahoo Finance lookups`,
      };
    }

    throw new Error(`No browser demo dataset available for '${symbol}'. Try NVDA, AAPL, SPY, MSFT, TSLA, or upload a CSV.`);
  }

  window.QuantLensDemoData = {
    loadLiveSnapshot,
    getSnapshotMeta,
    getTickerDataset,
    bundledSymbols: Object.keys(BUNDLED_PROFILES),
  };
})();
