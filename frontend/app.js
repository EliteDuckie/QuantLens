(() => {
  'use strict';

  const IS_STATIC_HOST =
    window.location.protocol === 'file:' ||
    window.location.hostname.endsWith('.github.io');

  const DEFAULT_API_BASE = IS_STATIC_HOST
    ? ''
    : window.location.protocol.startsWith('http') &&
        ['8000', '3000', '80', ''].includes(window.location.port)
      ? window.location.origin
      : 'http://127.0.0.1:8000';
  const STORAGE_KEY_API = 'quantlens_api_base_url';
  const STORAGE_KEY_RECENT = 'quantlens_recent_tickers';
  const MAX_RECENT_TICKERS = 6;

  // Recommended & popular tickers for instant 1-letter autocomplete
  const RECOMMENDED_SYMBOLS = ['NVDA', 'AAPL', 'SPY', 'MSFT', 'TSLA', 'AMZN', 'GOOGL', 'QQQ'];

  const POPULAR_TICKERS = [
    { symbol: 'NVDA', name: 'NVIDIA Corporation', type: 'Equity' },
    { symbol: 'AAPL', name: 'Apple Inc.', type: 'Equity' },
    { symbol: 'MSFT', name: 'Microsoft Corporation', type: 'Equity' },
    { symbol: 'GOOGL', name: 'Alphabet Inc. (Class A)', type: 'Equity' },
    { symbol: 'AMZN', name: 'Amazon.com, Inc.', type: 'Equity' },
    { symbol: 'META', name: 'Meta Platforms, Inc.', type: 'Equity' },
    { symbol: 'TSLA', name: 'Tesla, Inc.', type: 'Equity' },
    { symbol: 'SPY', name: 'SPDR S&P 500 ETF Trust', type: 'ETF' },
    { symbol: 'QQQ', name: 'Invesco QQQ Trust (Nasdaq-100)', type: 'ETF' },
    { symbol: 'VOO', name: 'Vanguard S&P 500 ETF', type: 'ETF' },
    { symbol: 'VTI', name: 'Vanguard Total Stock Market ETF', type: 'ETF' },
    { symbol: 'IWM', name: 'iShares Russell 2000 ETF', type: 'ETF' },
    { symbol: 'DIA', name: 'SPDR Dow Jones Industrial Average ETF', type: 'ETF' },
    { symbol: 'AMD', name: 'Advanced Micro Devices, Inc.', type: 'Equity' },
    { symbol: 'AVGO', name: 'Broadcom Inc.', type: 'Equity' },
    { symbol: 'INTC', name: 'Intel Corporation', type: 'Equity' },
    { symbol: 'TSM', name: 'Taiwan Semiconductor Manufacturing', type: 'Equity' },
    { symbol: 'ASML', name: 'ASML Holding N.V.', type: 'Equity' },
    { symbol: 'NFLX', name: 'Netflix, Inc.', type: 'Equity' },
    { symbol: 'ORCL', name: 'Oracle Corporation', type: 'Equity' },
    { symbol: 'CRM', name: 'Salesforce, Inc.', type: 'Equity' },
    { symbol: 'PLTR', name: 'Palantir Technologies Inc.', type: 'Equity' },
    { symbol: 'UBER', name: 'Uber Technologies, Inc.', type: 'Equity' },
    { symbol: 'SHOP', name: 'Shopify Inc.', type: 'Equity' },
    { symbol: 'SNOW', name: 'Snowflake Inc.', type: 'Equity' },
    { symbol: 'COIN', name: 'Coinbase Global, Inc.', type: 'Equity' },
    { symbol: 'MSTR', name: 'Strategy (MicroStrategy Inc.)', type: 'Equity' },
    { symbol: 'SOFI', name: 'SoFi Technologies, Inc.', type: 'Equity' },
    { symbol: 'RIVN', name: 'Rivian Automotive, Inc.', type: 'Equity' },
    { symbol: 'JPM', name: 'JPMorgan Chase & Co.', type: 'Equity' },
    { symbol: 'BAC', name: 'Bank of America Corporation', type: 'Equity' },
    { symbol: 'GS', name: 'The Goldman Sachs Group, Inc.', type: 'Equity' },
    { symbol: 'V', name: 'Visa Inc.', type: 'Equity' },
    { symbol: 'MA', name: 'Mastercard Incorporated', type: 'Equity' },
    { symbol: 'BRK-B', name: 'Berkshire Hathaway Inc.', type: 'Equity' },
    { symbol: 'LLY', name: 'Eli Lilly and Company', type: 'Equity' },
    { symbol: 'JNJ', name: 'Johnson & Johnson', type: 'Equity' },
    { symbol: 'UNH', name: 'UnitedHealth Group Incorporated', type: 'Equity' },
    { symbol: 'NVO', name: 'Novo Nordisk A/S', type: 'Equity' },
    { symbol: 'WMT', name: 'Walmart Inc.', type: 'Equity' },
    { symbol: 'COST', name: 'Costco Wholesale Corporation', type: 'Equity' },
    { symbol: 'HD', name: 'The Home Depot, Inc.', type: 'Equity' },
    { symbol: 'DIS', name: 'The Walt Disney Company', type: 'Equity' },
    { symbol: 'KO', name: 'The Coca-Cola Company', type: 'Equity' },
    { symbol: 'PEP', name: 'PepsiCo, Inc.', type: 'Equity' },
    { symbol: 'MCD', name: "McDonald's Corporation", type: 'Equity' },
    { symbol: 'NKE', name: 'NIKE, Inc.', type: 'Equity' },
    { symbol: 'SBUX', name: 'Starbucks Corporation', type: 'Equity' },
    { symbol: 'XOM', name: 'Exxon Mobil Corporation', type: 'Equity' },
    { symbol: 'CVX', name: 'Chevron Corporation', type: 'Equity' },
    { symbol: 'BA', name: 'The Boeing Company', type: 'Equity' },
    { symbol: 'CAT', name: 'Caterpillar Inc.', type: 'Equity' },
    { symbol: 'GE', name: 'GE Aerospace', type: 'Equity' },
    { symbol: 'BABA', name: 'Alibaba Group Holding Limited', type: 'Equity' },
    { symbol: 'GLD', name: 'SPDR Gold Shares ETF', type: 'ETF' },
    { symbol: 'SLV', name: 'iShares Silver Trust ETF', type: 'ETF' },
    { symbol: 'TLT', name: 'iShares 20+ Year Treasury Bond ETF', type: 'ETF' },
    { symbol: 'BTC-USD', name: 'Bitcoin USD', type: 'Crypto' },
    { symbol: 'ETH-USD', name: 'Ethereum USD', type: 'Crypto' },
  ];

  const POPULAR_BY_SYMBOL = new Map(POPULAR_TICKERS.map((item) => [item.symbol, item]));

  const state = {
    mode: 'ticker', // 'ticker' | 'csv'
    runtimeMode: IS_STATIC_HOST ? 'browser' : 'api', // 'api' | 'browser'
    demoBannerDismissed: false,
    hasBootstrappedDemo: false,
    selectedFile: null,
    activeRunId: null,
    currentResult: null,
    runs: [],
    showBands: true,
    chart: null,
    isLoading: false,
    dropdownOpen: false,
    dropdownItems: [],
    highlightedIndex: -1,
    searchTimer: null,
    searchAbort: null,
    remoteSearchCache: new Map(),
  };

  // DOM References
  const el = {
    engineHeaderBadge: document.getElementById('engineHeaderBadge'),
    apiBaseUrlInput: document.getElementById('apiBaseUrlInput'),
    healthBadge: document.getElementById('healthBadge'),
    healthDot: document.getElementById('healthDot'),
    healthText: document.getElementById('healthText'),

    demoModeBanner: document.getElementById('demoModeBanner'),
    demoModeTitle: document.getElementById('demoModeTitle'),
    demoModeMessage: document.getElementById('demoModeMessage'),
    dismissDemoBtn: document.getElementById('dismissDemoBtn'),

    tabTicker: document.getElementById('tabTicker'),
    tabCsv: document.getElementById('tabCsv'),
    quickTickersWrap: document.getElementById('quickTickersWrap'),
    tickerModePanel: document.getElementById('tickerModePanel'),
    csvModePanel: document.getElementById('csvModePanel'),

    analyzeForm: document.getElementById('analyzeForm'),
    tickerComboboxWrap: document.getElementById('tickerComboboxWrap'),
    tickerInput: document.getElementById('tickerInput'),
    clearTickerBtn: document.getElementById('clearTickerBtn'),
    tickerDropdown: document.getElementById('tickerDropdown'),
    periodSelect: document.getElementById('periodSelect'),
    csvDropZone: document.getElementById('csvDropZone'),
    csvFileInput: document.getElementById('csvFileInput'),
    csvFileLabel: document.getElementById('csvFileLabel'),
    loadSampleBtn: document.getElementById('loadSampleBtn'),
    windowInput: document.getElementById('windowInput'),
    zThresholdSlider: document.getElementById('zThresholdSlider'),
    zThresholdValue: document.getElementById('zThresholdValue'),
    analyzeBtn: document.getElementById('analyzeBtn'),
    analyzeSpinner: document.getElementById('analyzeSpinner'),
    analyzeBtnText: document.getElementById('analyzeBtnText'),

    errorBanner: document.getElementById('errorBanner'),
    errorMessage: document.getElementById('errorMessage'),
    dismissErrorBtn: document.getElementById('dismissErrorBtn'),
    fallbackBanner: document.getElementById('fallbackBanner'),
    fallbackMessage: document.getElementById('fallbackMessage'),
    dismissFallbackBtn: document.getElementById('dismissFallbackBtn'),

    kpiMean: document.getElementById('kpiMean'),
    kpiRange: document.getElementById('kpiRange'),
    kpiStdDev: document.getElementById('kpiStdDev'),
    kpiSlope: document.getElementById('kpiSlope'),
    kpiAnomalies: document.getElementById('kpiAnomalies'),
    kpiAnomalyRate: document.getElementById('kpiAnomalyRate'),
    kpiDrawdown: document.getElementById('kpiDrawdown'),
    kpiComputeLabel: document.getElementById('kpiComputeLabel'),
    kpiComputeTip: document.getElementById('kpiComputeTip'),
    kpiComputeTime: document.getElementById('kpiComputeTime'),
    kpiCount: document.getElementById('kpiCount'),

    chartTitle: document.getElementById('chartTitle'),
    chartSubtitle: document.getElementById('chartSubtitle'),
    chartSourceBadge: document.getElementById('chartSourceBadge'),
    chartRunBadge: document.getElementById('chartRunBadge'),
    toggleBandsBtn: document.getElementById('toggleBandsBtn'),
    exportJsonBtn: document.getElementById('exportJsonBtn'),
    priceChartCanvas: document.getElementById('priceChart'),
    chartEmptyState: document.getElementById('chartEmptyState'),
    chartLoadingOverlay: document.getElementById('chartLoadingOverlay'),
    chartLoadingText: document.getElementById('chartLoadingText'),
    emptyAnalyzeTickerBtn: document.getElementById('emptyAnalyzeTickerBtn'),
    emptyLoadSampleBtn: document.getElementById('emptyLoadSampleBtn'),

    anomaliesTableCount: document.getElementById('anomaliesTableCount'),
    anomaliesTableBody: document.getElementById('anomaliesTableBody'),

    runsHelpTip: document.getElementById('runsHelpTip'),
    runsCountBadge: document.getElementById('runsCountBadge'),
    refreshRunsBtn: document.getElementById('refreshRunsBtn'),
    refreshRunsIcon: document.getElementById('refreshRunsIcon'),
    runsErrorBanner: document.getElementById('runsErrorBanner'),
    runsList: document.getElementById('runsList'),
    floatingTooltip: document.getElementById('floatingTooltip'),
  };

  // --- Utilities ---

  function getApiBase() {
    const raw = (el.apiBaseUrlInput?.value ?? DEFAULT_API_BASE).trim();
    return raw.replace(/\/+$/, '');
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function fmtNum(val, decimals = 2) {
    if (val === null || val === undefined || !Number.isFinite(Number(val))) {
      return '—';
    }
    return Number(val).toLocaleString(undefined, {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
  }

  function isCurrencySeries(data) {
    return data?.source_type === 'ticker';
  }

  function fmtPrice(val, isCurrency, decimals = 2) {
    const formatted = fmtNum(val, decimals);
    if (formatted === '—') return '—';
    return isCurrency ? `$${formatted}` : formatted;
  }

  function fmtCompactAxisDate(tsStr, includeYear) {
    if (!tsStr) return '';
    // Parse YYYY-MM-DD safely without local timezone shifting the day backwards
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(tsStr);
    if (!m) return tsStr;
    const year = Number(m[1]);
    const monthIdx = Number(m[2]) - 1;
    const day = Number(m[3]);
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const mon = months[monthIdx] || m[2];
    if (includeYear) {
      return `${mon} '${String(year).slice(-2)}`;
    }
    return `${mon} ${day}`;
  }

  function fmtSignedPct(val) {
    if (val === null || val === undefined || !Number.isFinite(Number(val))) {
      return '—';
    }
    const n = Number(val);
    const sign = n > 0 ? '+' : '';
    return `${sign}${n.toFixed(2)}%`;
  }

  function fmtSignedZ(val) {
    if (val === null || val === undefined || !Number.isFinite(Number(val))) {
      return '—';
    }
    const n = Number(val);
    const sign = n > 0 ? '+' : '';
    return `${sign}${n.toFixed(2)}σ`;
  }

  function fmtDateShort(isoStr) {
    if (!isoStr) return '';
    const d = new Date(isoStr);
    if (Number.isNaN(d.getTime())) return isoStr;
    return d.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  function extractErrorMessage(payload, fallbackStatus) {
    if (!payload) return `Request failed (HTTP ${fallbackStatus}).`;
    if (typeof payload.detail === 'string') return payload.detail;
    if (Array.isArray(payload.detail)) {
      return payload.detail
        .map((item) => {
          const loc = Array.isArray(item.loc) ? item.loc.join('.') : '';
          return loc ? `${loc}: ${item.msg}` : item.msg || JSON.stringify(item);
        })
        .join('; ');
    }
    if (payload.message) return payload.message;
    return `Request failed (HTTP ${fallbackStatus}).`;
  }

  async function apiFetch(path, options = {}) {
    const url = `${getApiBase()}${path}`;
    let response;
    try {
      response = await fetch(url, options);
    } catch (err) {
      throw new Error(
        `Cannot reach backend at ${getApiBase()}. Make sure FastAPI is running on port 8000 (and restart uvicorn if it was started before the latest update).`
      );
    }

    let data = null;
    const text = await response.text();
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        data = { detail: text };
      }
    }

    if (!response.ok) {
      throw new Error(extractErrorMessage(data, response.status));
    }

    return data;
  }

  // --- Alerts & Loading States ---

  function showError(message) {
    el.errorMessage.textContent = message;
    el.errorBanner.classList.remove('hidden');
  }

  function hideError() {
    el.errorBanner.classList.add('hidden');
  }

  function showFallbackNotice(message) {
    el.fallbackMessage.textContent = message;
    el.fallbackBanner.classList.remove('hidden');
  }

  function hideFallbackNotice() {
    el.fallbackBanner.classList.add('hidden');
  }

  function setLoading(isLoading, message = 'Running C++17 numerical engine...') {
    state.isLoading = isLoading;
    el.analyzeBtn.disabled = isLoading;
    el.loadSampleBtn.disabled = isLoading;
    el.analyzeSpinner.classList.toggle('hidden', !isLoading);
    el.analyzeBtnText.textContent = isLoading
      ? 'Analyzing...'
      : state.mode === 'csv'
        ? 'Analyze CSV'
        : 'Analyze';

    el.chartLoadingText.textContent = message;
    el.chartLoadingOverlay.classList.toggle('hidden', !isLoading);
  }

  // --- Backend Health Check & Browser WASM Mode ---

  function activateApiMode() {
    state.runtimeMode = 'api';
    if (el.engineHeaderBadge) {
      el.engineHeaderBadge.textContent = 'C++17 Engine';
    }
    if (el.kpiComputeLabel) {
      el.kpiComputeLabel.textContent = 'C++ Compute Time';
    }
    if (el.kpiComputeTip) {
      el.kpiComputeTip.setAttribute(
        'data-tooltip',
        'Exact execution time (in milliseconds) measured inside the compiled C++17 numerical engine using std::chrono::high_resolution_clock.'
      );
    }
    if (el.runsHelpTip) {
      el.runsHelpTip.setAttribute(
        'data-tooltip',
        'Every analysis run is saved in PostgreSQL. Click any past run to reload its chart and anomalies, or click the trash icon to delete it.'
      );
    }
    el.demoModeBanner?.classList.add('hidden');
  }

  async function activateBrowserMode() {
    state.runtimeMode = 'browser';

    const localEngine = window.QuantLensLocalEngine;
    const demoData = window.QuantLensDemoData;
    const info = localEngine ? await localEngine.init() : { isWasm: false, label: 'Browser Engine' };
    if (demoData) {
      await demoData.loadLiveSnapshot();
    }
    const snap = demoData ? demoData.getSnapshotMeta() : { hasRealSnapshot: false };

    if (el.engineHeaderBadge) {
      el.engineHeaderBadge.textContent = info.isWasm ? 'C++17 WASM' : 'Browser Engine';
    }
    el.healthDot.className = 'w-2 h-2 rounded-full bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.85)]';
    el.healthText.textContent = info.isWasm ? 'C++17 WASM Ready' : 'Browser Mode Ready';
    el.healthBadge.title = info.isWasm
      ? 'Running compiled C++17 engine via WebAssembly in your browser. Enter a FastAPI URL in the API bar to connect a live backend.'
      : 'Running in-browser JS fallback engine. Enter a FastAPI URL in the API bar to connect a live backend.';

    if (el.kpiComputeLabel) {
      el.kpiComputeLabel.textContent = info.isWasm ? 'C++17 WASM Time' : 'Compute Time';
    }
    if (el.kpiComputeTip) {
      el.kpiComputeTip.setAttribute(
        'data-tooltip',
        info.isWasm
          ? 'Exact execution time (in milliseconds) measured inside your compiled C++17 engine running in-browser via WebAssembly.'
          : 'Execution time (in milliseconds) measured inside the in-browser statistical engine.'
      );
    }
    if (el.runsHelpTip) {
      el.runsHelpTip.setAttribute(
        'data-tooltip',
        'In Browser Mode, past runs are saved locally in your browser (localStorage). Connect a FastAPI backend for PostgreSQL persistence.'
      );
    }

    if (el.demoModeTitle && el.demoModeMessage) {
      el.demoModeTitle.textContent = info.isWasm
        ? 'Interactive Browser Mode — C++17 WebAssembly Engine'
        : 'Interactive Browser Mode — Client-Side Engine';

      const dataDesc = snap.hasRealSnapshot
        ? `real Yahoo Finance snapshots (updated ${snap.generatedAt})`
        : 'bundled multi-year market datasets';

      el.demoModeMessage.innerHTML =
        `Running ${info.isWasm ? 'the compiled C++17 numerical engine directly in your browser via WebAssembly' : 'the statistical engine directly in your browser'} with ${escapeHtml(dataDesc)}, live CSV uploads, and localStorage Past Runs. For live Yahoo Finance + PostgreSQL persistence, run the full stack via ` +
        '<a href="https://github.com/EliteDuckie/QuantLens" target="_blank" rel="noopener" class="underline text-sky-300 hover:text-white">Docker Compose</a>.';
    }

    if (!state.demoBannerDismissed) {
      el.demoModeBanner?.classList.remove('hidden');
    }

    await fetchRuns();

    if (!state.hasBootstrappedDemo && !state.currentResult) {
      state.hasBootstrappedDemo = true;
      if (state.runs.length > 0) {
        await loadRunById(state.runs[0].id);
      } else {
        el.tickerInput.value = 'NVDA';
        el.periodSelect.value = '6mo';
        updateClearTickerBtn();
        await runTickerAnalysis();
      }
    }
  }

  async function checkHealth() {
    const apiBase = getApiBase();
    if (!apiBase) {
      await activateBrowserMode();
      return;
    }

    el.healthDot.className = 'w-2 h-2 rounded-full bg-amber-400 animate-pulse';
    el.healthText.textContent = 'Checking API...';
    el.healthBadge.title = `Checking ${apiBase}/api/health`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);

    try {
      const res = await fetch(`${apiBase}/api/health`, { signal: controller.signal });
      clearTimeout(timer);
      const data = await res.json().catch(() => null);

      if (res.ok && data?.status === 'ok') {
        activateApiMode();
        el.healthDot.className = 'w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]';
        el.healthText.textContent = 'API & Engine Ready';
        el.healthBadge.title = `PostgreSQL connected | Engine: ${data.engine?.path || 'ready'}`;
        await fetchRuns();
      } else if (data && typeof data === 'object' && ('database' in data || 'engine' in data)) {
        activateApiMode();
        const dbState = data?.database?.connected ? 'DB OK' : `DB Error: ${data?.database?.error || 'down'}`;
        const engState = data?.engine?.available ? 'Engine OK' : `Engine Error: ${data?.engine?.error || 'missing'}`;
        el.healthDot.className = 'w-2 h-2 rounded-full bg-amber-400';
        el.healthText.textContent = 'Backend Degraded';
        el.healthBadge.title = `${dbState} | ${engState}`;
        await fetchRuns();
      } else {
        await activateBrowserMode();
      }
    } catch {
      clearTimeout(timer);
      await activateBrowserMode();
    }
  }

  // --- Series Reconstruction (for reloading saved runs via GET /api/runs/{id}) ---

  function reconstructSeriesFromPricePoints(pricePoints, windowSize, zThreshold, anomalies) {
    const anomalyMap = new Map();
    for (const a of anomalies || []) {
      anomalyMap.set(a.timestamp, a);
    }

    const n = pricePoints.length;
    const w = Math.max(2, Number(windowSize) || 20);
    const zThresh = Number(zThreshold) || 2.5;
    const series = [];
    let rollingSum = 0;

    for (let i = 0; i < n; i++) {
      const pt = pricePoints[i];
      const val = Number(pt.value);
      let dailyReturnPct = null;

      if (i > 0) {
        const prev = Number(pricePoints[i - 1].value);
        if (Math.abs(prev) > 1e-12) {
          dailyReturnPct = ((val - prev) / prev) * 100.0;
        }
      }

      rollingSum += val;
      if (i >= w) {
        rollingSum -= Number(pricePoints[i - w].value);
      }

      let rollingMean = null;
      let upperBand = null;
      let lowerBand = null;
      let zScore = null;
      let isAnomaly = false;

      if (i + 1 >= w) {
        rollingMean = rollingSum / w;
        let sqDiff = 0;
        for (let j = i + 1 - w; j <= i; j++) {
          const diff = Number(pricePoints[j].value) - rollingMean;
          sqDiff += diff * diff;
        }
        const rStd = Math.sqrt(sqDiff / (w - 1));
        upperBand = rollingMean + 2.0 * rStd;
        lowerBand = rollingMean - 2.0 * rStd;
        zScore = rStd > 1e-12 ? (val - rollingMean) / rStd : 0.0;

        const savedAnomaly = anomalyMap.get(pt.timestamp);
        if (savedAnomaly) {
          isAnomaly = true;
          zScore = Number(savedAnomaly.z_score);
          if (savedAnomaly.pct_return !== null && savedAnomaly.pct_return !== undefined) {
            dailyReturnPct = Number(savedAnomaly.pct_return);
          }
        } else {
          isAnomaly = Math.abs(zScore) >= zThresh;
        }
      }

      series.push({
        timestamp: pt.timestamp,
        value: val,
        daily_return_pct: dailyReturnPct,
        rolling_mean: rollingMean,
        upper_band: upperBand,
        lower_band: lowerBand,
        z_score: zScore,
        is_anomaly: isAnomaly,
      });
    }

    return series;
  }

  // Normalize responses from both POST /api/analyze and GET /api/runs/{id}
  function normalizeAnalysisPayload(raw) {
    const runId = raw.run_id ?? raw.id ?? null;
    const summary = raw.summary || {};
    const windowSize = raw.window_size ?? summary.window ?? 20;
    const zThreshold = raw.z_threshold ?? summary.z_threshold ?? 2.5;
    const rawAnomalies = Array.isArray(raw.anomalies) ? raw.anomalies : [];

    let series = Array.isArray(raw.series) ? raw.series : null;
    if (!series && Array.isArray(raw.price_points)) {
      series = reconstructSeriesFromPricePoints(raw.price_points, windowSize, zThreshold, rawAnomalies);
    }
    series = series || [];

    const anomalies = rawAnomalies.map((a) => ({
      timestamp: a.timestamp,
      value: Number(a.value),
      daily_return_pct: a.daily_return_pct ?? a.pct_return ?? null,
      z_score: Number(a.z_score),
    }));

    return {
      run_id: runId,
      dataset_id: raw.dataset_id,
      source_type: raw.source_type || 'unknown',
      symbol: raw.symbol || 'Dataset',
      fallback_used: Boolean(raw.fallback_used),
      fallback_reason: raw.fallback_reason || null,
      window_size: windowSize,
      z_threshold: zThreshold,
      execution_time_ms: Number(raw.execution_time_ms ?? 0),
      created_at: raw.created_at || null,
      summary,
      series,
      anomalies,
    };
  }

  // --- Rendering: KPI Cards ---

  function renderKpis(data) {
    const s = data.summary || {};
    const count = s.count ?? data.series.length ?? 0;
    const anomalyCount = s.anomaly_count ?? data.anomalies.length ?? 0;
    const rate = count > 0 ? ((anomalyCount / count) * 100).toFixed(1) : '0.0';
    const slope = s.regression_slope;
    const isUsd = isCurrencySeries(data);

    el.kpiMean.textContent = fmtPrice(s.mean, isUsd, 2);
    el.kpiRange.textContent = `Min ${fmtPrice(s.min, isUsd, 2)} / Max ${fmtPrice(s.max, isUsd, 2)}`;

    el.kpiStdDev.textContent = fmtPrice(s.std_dev, isUsd, 2);
    if (slope !== undefined && slope !== null && Number.isFinite(Number(slope))) {
      const slopeSign = Number(slope) >= 0 ? '+' : '';
      const unitPrefix = isUsd ? '$' : '';
      el.kpiSlope.textContent = `Trend: ${slopeSign}${unitPrefix}${Number(slope).toFixed(3)}/day`;
    } else {
      el.kpiSlope.textContent = 'Trend: —';
    }

    el.kpiAnomalies.textContent = String(anomalyCount);
    el.kpiAnomalyRate.textContent = `${rate}% of pts (|z| ≥ ${Number(data.z_threshold).toFixed(1)})`;

    el.kpiDrawdown.textContent = `${fmtNum(s.max_drawdown_pct, 2)}%`;

    const execMs = Number(data.execution_time_ms);
    el.kpiComputeTime.textContent =
      state.runtimeMode === 'browser' && execMs <= 0
        ? '< 0.100 ms'
        : `${execMs.toFixed(3)} ms`;
    el.kpiCount.textContent = `${count} data points`;
  }

  // --- Rendering: Chart.js Interactive Chart ---

  function renderChart(data) {
    el.chartEmptyState.classList.add('hidden');
    el.exportJsonBtn.disabled = false;

    const isUsd = isCurrencySeries(data);
    el.chartTitle.textContent = `${data.symbol} — Price & Bollinger Bands`;
    el.chartSubtitle.textContent = `Window: ${data.window_size}d  •  Z-Threshold: ±${Number(data.z_threshold).toFixed(1)}σ  •  ${data.series.length} observations`;

    el.chartSourceBadge.textContent = data.source_type === 'local_csv' ? 'fallback csv' : data.source_type;
    el.chartSourceBadge.classList.remove('hidden');

    if (data.run_id !== null) {
      el.chartRunBadge.textContent = `Run #${data.run_id}`;
      el.chartRunBadge.classList.remove('hidden');
    } else {
      el.chartRunBadge.classList.add('hidden');
    }

    const labels = data.series.map((p) => p.timestamp);
    const values = data.series.map((p) => p.value);
    const rollingMeans = data.series.map((p) => p.rolling_mean);
    const upperBands = data.series.map((p) => p.upper_band);
    const lowerBands = data.series.map((p) => p.lower_band);
    const anomalyPoints = data.series.map((p) => (p.is_anomaly ? p.value : null));

    // Decide compact date label format based on total date span
    let spanDays = labels.length;
    if (labels.length >= 2) {
      const firstMs = Date.parse(labels[0]);
      const lastMs = Date.parse(labels[labels.length - 1]);
      if (Number.isFinite(firstMs) && Number.isFinite(lastMs)) {
        spanDays = Math.abs(lastMs - firstMs) / (1000 * 60 * 60 * 24);
      }
    }
    const useMonthYearTicks = spanDays > 160;

    if (state.chart) {
      state.chart.destroy();
      state.chart = null;
    }

    const ctx = el.priceChartCanvas.getContext('2d');
    state.chart = new Chart(ctx, {
      type: 'line',
      data: {
        labels,
        datasets: [
          {
            label: 'Upper Band (+2σ)',
            data: upperBands,
            borderColor: 'rgba(56, 189, 248, 0.35)',
            backgroundColor: 'rgba(56, 189, 248, 0.10)',
            borderWidth: 1,
            borderDash: [4, 4],
            pointRadius: 0,
            pointHoverRadius: 0,
            fill: '+1', // Shades cleanly between Upper Band (index 0) and Lower Band (index 1)
            tension: 0.15,
            hidden: !state.showBands,
            order: 4,
          },
          {
            label: 'Lower Band (-2σ)',
            data: lowerBands,
            borderColor: 'rgba(56, 189, 248, 0.35)',
            borderWidth: 1,
            borderDash: [4, 4],
            pointRadius: 0,
            pointHoverRadius: 0,
            fill: false,
            tension: 0.15,
            hidden: !state.showBands,
            order: 4,
          },
          {
            label: `Rolling Mean (${data.window_size}d)`,
            data: rollingMeans,
            borderColor: '#f59e0b',
            borderWidth: 1.75,
            pointRadius: 0,
            pointHoverRadius: 3,
            fill: false,
            tension: 0.2,
            order: 3,
          },
          {
            label: isUsd ? 'Price (USD $)' : 'Price / Value',
            data: values,
            borderColor: '#38bdf8',
            backgroundColor: '#38bdf8',
            borderWidth: 2.2,
            pointRadius: 0,
            pointHoverRadius: 4.5,
            pointHoverBackgroundColor: '#38bdf8',
            pointHoverBorderColor: '#080c14',
            pointHoverBorderWidth: 2,
            fill: false,
            tension: 0.1,
            order: 2,
          },
          {
            label: 'Flagged Anomaly',
            data: anomalyPoints,
            showLine: false,
            borderColor: '#fff1f2',
            backgroundColor: '#f43f5e',
            pointRadius: 6.5,
            pointHoverRadius: 9.5,
            pointBorderColor: '#fff1f2',
            pointBorderWidth: 2,
            pointStyle: 'circle',
            order: 1,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 350 },
        interaction: {
          mode: 'index',
          intersect: false,
        },
        plugins: {
          legend: {
            position: 'top',
            align: 'end',
            labels: {
              color: '#cbd5e1',
              usePointStyle: true,
              boxWidth: 8,
              boxHeight: 8,
              padding: 16,
              font: { family: 'Inter, sans-serif', size: 11 },
            },
          },
          tooltip: {
            backgroundColor: 'rgba(15, 23, 42, 0.96)',
            titleColor: '#f8fafc',
            bodyColor: '#cbd5e1',
            borderColor: 'rgba(56, 189, 248, 0.35)',
            borderWidth: 1,
            padding: 12,
            cornerRadius: 10,
            displayColors: false,
            titleFont: { family: 'JetBrains Mono, monospace', size: 12, weight: '600' },
            bodyFont: { family: 'JetBrains Mono, monospace', size: 11.5 },
            callbacks: {
              title(items) {
                if (!items.length) return '';
                const idx = items[0].dataIndex;
                const pt = data.series[idx];
                return pt?.is_anomaly ? `Date: ${pt.timestamp}  •  ANOMALY` : `Date: ${pt?.timestamp || ''}`;
              },
              label() {
                // Use afterBody for clean unified rows without duplicate dataset lines
                return null;
              },
              afterBody(items) {
                if (!items.length) return [];
                const idx = items[0].dataIndex;
                const pt = data.series[idx];
                if (!pt) return [];

                const lines = [
                  `${isUsd ? 'Price:' : 'Value:'}        ${fmtPrice(pt.value, isUsd, 2)}`,
                  `% Return:     ${fmtSignedPct(pt.daily_return_pct)}`,
                  `Z-Score:      ${fmtSignedZ(pt.z_score)}`,
                ];
                if (pt.rolling_mean !== null) {
                  lines.push(`Rolling Mean: ${fmtPrice(pt.rolling_mean, isUsd, 2)}`);
                  lines.push(
                    `Bands (±2σ):  [${fmtPrice(pt.lower_band, isUsd, 2)}, ${fmtPrice(pt.upper_band, isUsd, 2)}]`
                  );
                }
                return lines;
              },
            },
          },
        },
        scales: {
          x: {
            grid: { color: 'rgba(148, 163, 184, 0.06)' },
            title: {
              display: true,
              text: 'Date',
              color: '#94a3b8',
              font: { family: 'Inter, sans-serif', size: 11.5, weight: '600' },
              padding: { top: 8 },
            },
            ticks: {
              color: '#64748b',
              autoSkip: true,
              autoSkipPadding: 28,
              maxRotation: 0,
              minRotation: 0,
              font: { family: 'JetBrains Mono, monospace', size: 11 },
              callback(value) {
                const rawLabel = this.getLabelForValue(value);
                return fmtCompactAxisDate(rawLabel, useMonthYearTicks);
              },
            },
          },
          y: {
            grid: { color: 'rgba(148, 163, 184, 0.08)' },
            title: {
              display: true,
              text: isUsd ? 'Price (USD $)' : 'Value',
              color: '#94a3b8',
              font: { family: 'Inter, sans-serif', size: 11.5, weight: '600' },
              padding: { bottom: 8 },
            },
            ticks: {
              color: '#94a3b8',
              font: { family: 'JetBrains Mono, monospace', size: 11 },
              callback(value) {
                const num = Number(value).toLocaleString(undefined, { maximumFractionDigits: 2 });
                return isUsd ? `$${num}` : num;
              },
            },
          },
        },
      },
    });
  }

  function highlightPointOnChart(timestamp) {
    if (!state.chart || !state.currentResult) return;
    const idx = state.currentResult.series.findIndex((p) => p.timestamp === timestamp);
    if (idx < 0) return;

    state.chart.setActiveElements([
      { datasetIndex: 3, index: idx },
      { datasetIndex: 4, index: idx },
    ]);
    state.chart.tooltip.setActiveElements(
      [
        { datasetIndex: 3, index: idx },
        { datasetIndex: 4, index: idx },
      ],
      { x: 0, y: 0 }
    );
    state.chart.update();
    el.priceChartCanvas.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  // --- Rendering: Flagged Anomalies Table ---

  function renderAnomaliesTable(data) {
    const list = data.anomalies || [];
    const isUsd = isCurrencySeries(data);
    el.anomaliesTableCount.textContent = `${list.length} flagged`;

    if (list.length === 0) {
      el.anomaliesTableBody.innerHTML = `
        <tr>
          <td colspan="5" class="py-10 px-5 text-center text-xs text-slate-400">
            No anomalies detected at threshold <span class="font-mono text-sky-300">|z| ≥ ${Number(data.z_threshold).toFixed(1)}</span>.
            Try lowering the Z-score slider to inspect milder deviations.
          </td>
        </tr>
      `;
      return;
    }

    el.anomaliesTableBody.innerHTML = list
      .map((a) => {
        const isSpike = Number(a.z_score) >= 0;
        const retVal = a.daily_return_pct;
        const retClass =
          retVal === null || retVal === undefined
            ? 'text-slate-400'
            : Number(retVal) >= 0
              ? 'text-emerald-400'
              : 'text-rose-400';

        const zClass = isSpike
          ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/25'
          : 'bg-rose-500/10 text-rose-300 border-rose-500/25';

        const directionBadge = isSpike
          ? '<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium bg-emerald-500/10 text-emerald-300 border border-emerald-500/20">▲ Spike</span>'
          : '<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium bg-rose-500/10 text-rose-300 border border-rose-500/20">▼ Drop</span>';

        return `
          <tr
            data-ts="${escapeHtml(a.timestamp)}"
            class="anomaly-row hover:bg-elevated/70 cursor-pointer transition"
          >
            <td class="py-3 px-5 font-mono text-slate-200">${escapeHtml(a.timestamp)}</td>
            <td class="py-3 px-5 font-mono text-right text-white font-medium">${fmtPrice(a.value, isUsd, 2)}</td>
            <td class="py-3 px-5 font-mono text-right ${retClass}">${fmtSignedPct(retVal)}</td>
            <td class="py-3 px-5 text-right">
              <span class="inline-block px-2 py-0.5 rounded-md font-mono text-xs border ${zClass}">
                ${fmtSignedZ(a.z_score)}
              </span>
            </td>
            <td class="py-3 px-5 text-right">${directionBadge}</td>
          </tr>
        `;
      })
      .join('');

    el.anomaliesTableBody.querySelectorAll('.anomaly-row').forEach((row) => {
      row.addEventListener('click', () => {
        highlightPointOnChart(row.dataset.ts);
      });
    });
  }

  function renderFullAnalysis(normalized) {
    state.currentResult = normalized;
    state.activeRunId = normalized.run_id;

    renderKpis(normalized);
    renderChart(normalized);
    renderAnomaliesTable(normalized);
    renderRunsSidebar();

    if (normalized.fallback_used) {
      showFallbackNotice(
        `Live market lookup failed (${normalized.fallback_reason || 'offline'}), so the local sample dataset was analyzed instead.`
      );
    } else {
      hideFallbackNotice();
    }
  }

  // --- Past Runs Sidebar ---

  function renderRunsSidebar() {
    el.runsCountBadge.textContent = String(state.runs.length);

    if (state.runs.length === 0) {
      const storageName = state.runtimeMode === 'browser' ? 'your browser (localStorage)' : 'PostgreSQL';
      el.runsList.innerHTML = `
        <div class="py-10 px-3 text-center text-xs text-slate-500">
          No saved runs yet. Analyze a ticker or CSV to persist runs in ${storageName}.
        </div>
      `;
      return;
    }

    el.runsList.innerHTML = state.runs
      .map((run) => {
        const isActive = state.activeRunId !== null && Number(run.id) === Number(state.activeRunId);
        const badgeClass =
          run.source_type === 'ticker'
            ? 'bg-sky-500/10 text-sky-300 border-sky-500/20'
            : run.source_type === 'local_csv'
              ? 'bg-amber-500/10 text-amber-300 border-amber-500/20'
              : 'bg-indigo-500/10 text-indigo-300 border-indigo-500/20';

        const sourceLabel = run.source_type === 'local_csv' ? 'fallback' : run.source_type;
        const anomalyCount = run.anomaly_count ?? run.summary?.anomaly_count ?? 0;

        return `
          <div
            data-run-id="${run.id}"
            class="run-card ${isActive ? 'active' : ''} group rounded-xl border border-slate-800/90 bg-canvas/60 hover:bg-elevated/80 hover:border-slate-700 p-3 cursor-pointer transition"
          >
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0">
                <div class="flex items-center gap-1.5">
                  <span class="font-mono text-xs font-semibold text-white truncate" title="${escapeHtml(run.symbol)}">
                    ${escapeHtml(run.symbol)}
                  </span>
                  <span class="shrink-0 px-1.5 py-0.5 rounded text-[10px] font-mono uppercase border ${badgeClass}">
                    ${escapeHtml(sourceLabel)}
                  </span>
                </div>
                <p class="text-[11px] text-slate-500 mt-0.5">${escapeHtml(fmtDateShort(run.created_at))}</p>
              </div>

              <button
                type="button"
                data-delete-id="${run.id}"
                title="Delete run #${run.id}"
                class="delete-run-btn shrink-0 p-1 rounded-md text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition"
              >
                <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                </svg>
              </button>
            </div>

            <div class="mt-2.5 flex items-center justify-between text-[11px] font-mono text-slate-400">
              <span>W=${run.window_size} • Z≥${Number(run.z_threshold).toFixed(1)}</span>
              <div class="flex items-center gap-2">
                <span class="${anomalyCount > 0 ? 'text-rose-400' : 'text-slate-500'}">${anomalyCount} anom</span>
                <span class="text-emerald-400/90">${Number(run.execution_time_ms).toFixed(2)}ms</span>
              </div>
            </div>
          </div>
        `;
      })
      .join('');

    el.runsList.querySelectorAll('.run-card').forEach((card) => {
      card.addEventListener('click', () => {
        const runId = Number(card.dataset.runId);
        loadRunById(runId);
      });
    });

    el.runsList.querySelectorAll('.delete-run-btn').forEach((btn) => {
      btn.addEventListener('click', (evt) => {
        evt.stopPropagation();
        const runId = Number(btn.dataset.deleteId);
        deleteRunById(runId);
      });
    });
  }

  async function fetchRuns() {
    el.refreshRunsIcon.classList.add('animate-spin');
    el.runsErrorBanner.classList.add('hidden');

    if (state.runtimeMode === 'browser') {
      try {
        state.runs = window.QuantLensLocalEngine ? window.QuantLensLocalEngine.store.listRuns() : [];
        renderRunsSidebar();
      } finally {
        el.refreshRunsIcon.classList.remove('animate-spin');
      }
      return;
    }

    try {
      const data = await apiFetch('/api/runs?limit=50');
      state.runs = Array.isArray(data.runs) ? data.runs : [];
      renderRunsSidebar();
    } catch (err) {
      el.runsErrorBanner.textContent = err.message;
      el.runsErrorBanner.classList.remove('hidden');
      if (state.runs.length === 0) {
        el.runsList.innerHTML = `
          <div class="py-8 px-3 text-center text-xs text-slate-500">
            Could not load runs. Check backend connection.
          </div>
        `;
      }
    } finally {
      el.refreshRunsIcon.classList.remove('animate-spin');
    }
  }

  async function loadRunById(runId) {
    hideError();
    setLoading(true, `Loading saved run #${runId}...`);

    try {
      let raw;
      if (state.runtimeMode === 'browser') {
        raw = window.QuantLensLocalEngine?.store.getRun(runId);
        if (!raw) {
          throw new Error(`Saved run #${runId} was not found in browser storage.`);
        }
      } else {
        raw = await apiFetch(`/api/runs/${runId}`);
      }
      const normalized = normalizeAnalysisPayload(raw);

      // Sync parameter controls to match the loaded run
      el.windowInput.value = String(normalized.window_size);
      el.zThresholdSlider.value = String(normalized.z_threshold);
      el.zThresholdValue.textContent = `${Number(normalized.z_threshold).toFixed(1)}σ`;

      renderFullAnalysis(normalized);
    } catch (err) {
      showError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function deleteRunById(runId) {
    hideError();
    try {
      if (state.runtimeMode === 'browser') {
        window.QuantLensLocalEngine?.store.deleteRun(runId);
      } else {
        await apiFetch(`/api/runs/${runId}`, { method: 'DELETE' });
      }
      state.runs = state.runs.filter((r) => Number(r.id) !== Number(runId));
      if (state.activeRunId === runId) {
        state.activeRunId = null;
        el.chartRunBadge.classList.add('hidden');
      }
      renderRunsSidebar();
    } catch (err) {
      showError(`Failed to delete run #${runId}: ${err.message}`);
    }
  }

  // --- Analysis Actions ---

  function getParameters() {
    const windowVal = parseInt(el.windowInput.value, 10);
    const zVal = parseFloat(el.zThresholdSlider.value);

    if (!Number.isInteger(windowVal) || windowVal < 2 || windowVal > 500) {
      throw new Error('Rolling window must be an integer between 2 and 500.');
    }
    if (!Number.isFinite(zVal) || zVal <= 0) {
      throw new Error('Z-score threshold must be a positive number.');
    }
    return { windowSize: windowVal, zThreshold: zVal };
  }

  async function runTickerAnalysis() {
    hideError();
    hideFallbackNotice();

    const ticker = el.tickerInput.value.trim().toUpperCase();
    const period = el.periodSelect.value;

    if (!ticker) {
      showError('Please enter a stock ticker symbol (e.g., NVDA, AAPL, SPY).');
      el.tickerInput.focus();
      return;
    }

    let params;
    try {
      params = getParameters();
    } catch (err) {
      showError(err.message);
      return;
    }

    if (state.runtimeMode === 'browser') {
      const engineLabel = window.QuantLensLocalEngine?.getEngineInfo?.().label || 'C++17 WASM';
      setLoading(true, `Analyzing ${ticker} (${period}) with ${engineLabel}...`);
      try {
        const dataset = await window.QuantLensDemoData.getTickerDataset(ticker, period);
        const engineOut = await window.QuantLensLocalEngine.analyzePoints(
          dataset.points,
          params.windowSize,
          params.zThreshold
        );
        const saved = window.QuantLensLocalEngine.store.saveRun(
          {
            source_type: dataset.source_type,
            symbol: dataset.symbol,
            fallback_used: dataset.fallback_used,
            fallback_reason: dataset.fallback_reason,
            window_size: params.windowSize,
            z_threshold: params.zThreshold,
            execution_time_ms: engineOut.execution_time_ms,
            summary: engineOut.summary,
            series: engineOut.series,
            anomalies: engineOut.anomalies,
          },
          dataset.points
        );

        const normalized = normalizeAnalysisPayload(saved);
        saveRecentTicker(ticker, POPULAR_BY_SYMBOL.get(ticker)?.name || '');
        closeTickerDropdown();
        renderFullAnalysis(normalized);
        await fetchRuns();
      } catch (err) {
        showError(err.message);
      } finally {
        setLoading(false);
      }
      return;
    }

    setLoading(true, `Fetching ${ticker} (${period}) and running C++17 engine...`);
    try {
      const raw = await apiFetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ticker,
          period,
          window: params.windowSize,
          z_threshold: params.zThreshold,
          allow_fallback: true,
        }),
      });

      const normalized = normalizeAnalysisPayload(raw);
      saveRecentTicker(ticker, POPULAR_BY_SYMBOL.get(ticker)?.name || '');
      closeTickerDropdown();
      renderFullAnalysis(normalized);
      await fetchRuns();
    } catch (err) {
      showError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function runCsvAnalysis(fileOverride = null) {
    hideError();
    hideFallbackNotice();

    const file = fileOverride || state.selectedFile;
    if (!file) {
      showError('Please select a CSV file or click "Load Sample Data".');
      return;
    }

    let params;
    try {
      params = getParameters();
    } catch (err) {
      showError(err.message);
      return;
    }

    if (state.runtimeMode === 'browser') {
      if (file.size > 10 * 1024 * 1024) {
        showError('Uploaded CSV exceeds maximum size of 10 MB.');
        return;
      }
      const engineLabel = window.QuantLensLocalEngine?.getEngineInfo?.().label || 'C++17 WASM';
      setLoading(true, `Analyzing ${file.name} with ${engineLabel}...`);
      try {
        const csvText = await file.text();
        const engineOut = await window.QuantLensLocalEngine.analyzeCsvText(
          csvText,
          params.windowSize,
          params.zThreshold
        );
        const saved = window.QuantLensLocalEngine.store.saveRun(
          {
            source_type: 'csv',
            symbol: file.name || 'uploaded.csv',
            fallback_used: false,
            fallback_reason: null,
            window_size: params.windowSize,
            z_threshold: params.zThreshold,
            execution_time_ms: engineOut.execution_time_ms,
            summary: engineOut.summary,
            series: engineOut.series,
            anomalies: engineOut.anomalies,
          },
          engineOut.points
        );

        const normalized = normalizeAnalysisPayload(saved);
        closeTickerDropdown();
        renderFullAnalysis(normalized);
        await fetchRuns();
      } catch (err) {
        showError(err.message);
      } finally {
        setLoading(false);
      }
      return;
    }

    const formData = new FormData();
    formData.append('file', file);
    formData.append('window', String(params.windowSize));
    formData.append('z_threshold', String(params.zThreshold));

    setLoading(true, `Uploading ${file.name} and running C++17 engine...`);
    try {
      const raw = await apiFetch('/api/analyze', {
        method: 'POST',
        body: formData,
      });

      const normalized = normalizeAnalysisPayload(raw);
      closeTickerDropdown();
      renderFullAnalysis(normalized);
      await fetchRuns();
    } catch (err) {
      showError(err.message);
    } finally {
      setLoading(false);
    }
  }

  function loadSampleCsvAndAnalyze() {
    if (!window.QUANTLENS_SAMPLE_CSV) {
      showError('Sample dataset helper failed to load.');
      return;
    }
    setMode('csv');
    const sampleFile = new File([window.QUANTLENS_SAMPLE_CSV], 'sample_data.csv', {
      type: 'text/csv',
    });
    setSelectedFile(sampleFile);
    runCsvAnalysis(sampleFile);
  }

  // --- UI Mode & Event Wiring ---

  function setMode(mode) {
    state.mode = mode;
    const isTicker = mode === 'ticker';

    el.tabTicker.classList.toggle('active', isTicker);
    el.tabTicker.setAttribute('aria-selected', String(isTicker));
    el.tabCsv.classList.toggle('active', !isTicker);
    el.tabCsv.setAttribute('aria-selected', String(!isTicker));

    el.tickerModePanel.classList.toggle('hidden', !isTicker);
    el.quickTickersWrap.classList.toggle('hidden', !isTicker);
    el.csvModePanel.classList.toggle('hidden', isTicker);

    if (!state.isLoading) {
      el.analyzeBtnText.textContent = isTicker ? 'Analyze' : 'Analyze CSV';
    }
  }

  function setSelectedFile(file) {
    state.selectedFile = file;
    if (file) {
      const kb = (file.size / 1024).toFixed(1);
      el.csvFileLabel.textContent = `${file.name} (${kb} KB)`;
      el.csvFileLabel.classList.remove('text-slate-400');
      el.csvFileLabel.classList.add('text-sky-300', 'font-mono');
    } else {
      el.csvFileLabel.textContent = 'Choose a .csv file or drag & drop here';
      el.csvFileLabel.classList.remove('text-sky-300', 'font-mono');
    }
  }

  function exportCurrentJson() {
    if (!state.currentResult) return;
    const blob = new Blob([JSON.stringify(state.currentResult, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const safeSym = (state.currentResult.symbol || 'dataset').replace(/[^a-zA-Z0-9_-]/g, '_');
    const runSuffix = state.currentResult.run_id ? `_run_${state.currentResult.run_id}` : '';
    a.href = url;
    a.download = `quantlens_${safeSym}${runSuffix}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  // --- Ticker Search Combobox (Recent History + Recommended + Live Search) ---

  function getRecentTickers() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY_RECENT) || '[]');
      if (!Array.isArray(raw)) return [];
      return raw
        .filter((item) => item && typeof item.symbol === 'string' && item.symbol.trim())
        .slice(0, MAX_RECENT_TICKERS);
    } catch {
      return [];
    }
  }

  function saveRecentTicker(symbol, name = '') {
    const clean = symbol.trim().toUpperCase();
    if (!clean) return;
    const knownName = name || POPULAR_BY_SYMBOL.get(clean)?.name || '';
    const existing = getRecentTickers().filter((item) => item.symbol !== clean);
    const updated = [{ symbol: clean, name: knownName }, ...existing].slice(0, MAX_RECENT_TICKERS);
    localStorage.setItem(STORAGE_KEY_RECENT, JSON.stringify(updated));
  }

  function removeRecentTicker(symbol) {
    const updated = getRecentTickers().filter((item) => item.symbol !== symbol);
    localStorage.setItem(STORAGE_KEY_RECENT, JSON.stringify(updated));
  }

  function clearRecentTickers() {
    localStorage.removeItem(STORAGE_KEY_RECENT);
  }

  function updateClearTickerBtn() {
    if (!el.clearTickerBtn) return;
    el.clearTickerBtn.classList.toggle('hidden', !el.tickerInput.value.trim());
  }

  function openTickerDropdown() {
    state.dropdownOpen = true;
    el.tickerDropdown.classList.remove('hidden');
    el.tickerInput.setAttribute('aria-expanded', 'true');
  }

  function closeTickerDropdown() {
    state.dropdownOpen = false;
    state.highlightedIndex = -1;
    el.tickerDropdown.classList.add('hidden');
    el.tickerInput.setAttribute('aria-expanded', 'false');
  }

  function filterLocalTickers(query) {
    const q = query.trim().toUpperCase();
    if (!q) return [];
    const startsWithSym = [];
    const containsSym = [];
    const matchesName = [];

    for (const item of POPULAR_TICKERS) {
      const sym = item.symbol.toUpperCase();
      const nm = item.name.toUpperCase();
      if (sym.startsWith(q)) {
        startsWithSym.push(item);
      } else if (sym.includes(q)) {
        containsSym.push(item);
      } else if (nm.includes(q)) {
        matchesName.push(item);
      }
    }
    return [...startsWithSym, ...containsSym, ...matchesName].slice(0, 8);
  }

  function buildDropdownRowHtml(item, index, options = {}) {
    const isHighlighted = index === state.highlightedIndex;
    const isRecent = Boolean(options.isRecent);
    const badge = item.type
      ? `<span class="px-1.5 py-0.5 rounded text-[10px] font-mono bg-canvas/80 text-slate-400 border border-slate-700/70">${escapeHtml(item.type)}</span>`
      : '';
    const removeBtn = isRecent
      ? `<button type="button" data-remove-recent="${escapeHtml(item.symbol)}" title="Remove from history" class="remove-recent-btn ml-1 p-1 rounded text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition">&times;</button>`
      : '';

    return `
      <div
        role="option"
        data-option-index="${index}"
        data-symbol="${escapeHtml(item.symbol)}"
        data-name="${escapeHtml(item.name || '')}"
        class="ticker-option ${isHighlighted ? 'highlighted' : ''} px-3.5 py-2.5 flex items-center justify-between gap-2 cursor-pointer hover:bg-elevated/80 transition"
      >
        <div class="flex items-center gap-2.5 min-w-0">
          ${
            isRecent
              ? '<svg class="w-3.5 h-3.5 text-slate-500 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>'
              : ''
          }
          <span class="font-mono text-xs font-semibold text-sky-300 shrink-0 w-16">${escapeHtml(item.symbol)}</span>
          <span class="text-xs text-slate-300 truncate">${escapeHtml(item.name || item.symbol)}</span>
        </div>
        <div class="flex items-center gap-1 shrink-0">
          ${badge}
          ${removeBtn}
        </div>
      </div>
    `;
  }

  function renderTickerDropdown(query, remoteResults = null, isSearchingRemote = false) {
    const q = (query || '').trim();
    const sections = [];
    const flatItems = [];

    if (!q) {
      const recents = getRecentTickers();
      const recentSet = new Set(recents.map((r) => r.symbol));

      if (recents.length > 0) {
        const rows = recents.map((item) => {
          const idx = flatItems.length;
          flatItems.push(item);
          return buildDropdownRowHtml(item, idx, { isRecent: true });
        });
        sections.push(`
          <div>
            <div class="px-3.5 py-2 flex items-center justify-between bg-canvas/60 border-b border-slate-800/80">
              <span class="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Recent Searches</span>
              <button type="button" id="clearAllRecentBtn" class="text-[11px] text-slate-500 hover:text-rose-400 transition">Clear</button>
            </div>
            <div class="divide-y divide-slate-800/50">${rows.join('')}</div>
          </div>
        `);
      }

      const recommended = RECOMMENDED_SYMBOLS.filter((sym) => !recentSet.has(sym))
        .map((sym) => POPULAR_BY_SYMBOL.get(sym))
        .filter(Boolean);

      if (recommended.length > 0) {
        const rows = recommended.map((item) => {
          const idx = flatItems.length;
          flatItems.push(item);
          return buildDropdownRowHtml(item, idx);
        });
        sections.push(`
          <div>
            <div class="px-3.5 py-2 bg-canvas/60 border-b border-slate-800/80 ${recents.length > 0 ? 'border-t' : ''}">
              <span class="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Recommended</span>
            </div>
            <div class="divide-y divide-slate-800/50">${rows.join('')}</div>
          </div>
        `);
      }
    } else {
      const seen = new Set();
      const localMatches = filterLocalTickers(q);
      const merged = [];

      // Prioritize matching recent searches first
      for (const r of getRecentTickers()) {
        if (
          r.symbol.toUpperCase().includes(q.toUpperCase()) ||
          (r.name || '').toUpperCase().includes(q.toUpperCase())
        ) {
          seen.add(r.symbol);
          merged.push({ ...r, _isRecent: true });
        }
      }

      for (const item of localMatches) {
        if (!seen.has(item.symbol)) {
          seen.add(item.symbol);
          merged.push(item);
        }
      }

      if (Array.isArray(remoteResults)) {
        for (const item of remoteResults) {
          if (item.symbol && !seen.has(item.symbol)) {
            seen.add(item.symbol);
            merged.push(item);
          }
        }
      }

      if (merged.length > 0) {
        const rows = merged.slice(0, 10).map((item) => {
          const idx = flatItems.length;
          flatItems.push(item);
          return buildDropdownRowHtml(item, idx, { isRecent: Boolean(item._isRecent) });
        });
        sections.push(`
          <div>
            <div class="px-3.5 py-2 flex items-center justify-between bg-canvas/60 border-b border-slate-800/80">
              <span class="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Matches for "${escapeHtml(q.toUpperCase())}"</span>
              ${
                isSearchingRemote
                  ? '<span class="text-[10px] font-mono text-sky-400 animate-pulse">Searching market...</span>'
                  : state.runtimeMode === 'browser'
                    ? '<span class="text-[10px] font-mono text-slate-500">Bundled Market Catalog</span>'
                    : '<span class="text-[10px] font-mono text-slate-500">Live Yahoo Finance</span>'
              }
            </div>
            <div class="divide-y divide-slate-800/50">${rows.join('')}</div>
          </div>
        `);
      } else {
        sections.push(`
          <div class="px-4 py-5 text-center text-xs text-slate-400">
            ${
              isSearchingRemote
                ? `<span class="text-sky-400 animate-pulse">Searching Yahoo Finance for "${escapeHtml(q.toUpperCase())}"...</span>`
                : `No matches found for "${escapeHtml(q.toUpperCase())}". Press Enter to try analyzing it directly.`
            }
          </div>
        `);
      }
    }

    state.dropdownItems = flatItems;
    if (state.highlightedIndex >= flatItems.length) {
      state.highlightedIndex = flatItems.length - 1;
    }

    el.tickerDropdown.innerHTML = sections.join('');

    // Wire click events inside dropdown
    el.tickerDropdown.querySelectorAll('.ticker-option').forEach((row) => {
      row.addEventListener('mousedown', (evt) => {
        if (evt.target.closest('.remove-recent-btn')) return;
        evt.preventDefault();
        selectTickerOption(row.dataset.symbol, row.dataset.name);
      });
    });

    el.tickerDropdown.querySelectorAll('.remove-recent-btn').forEach((btn) => {
      btn.addEventListener('mousedown', (evt) => {
        evt.preventDefault();
        evt.stopPropagation();
        removeRecentTicker(btn.dataset.removeRecent);
        renderTickerDropdown(el.tickerInput.value);
      });
    });

    const clearAllBtn = el.tickerDropdown.querySelector('#clearAllRecentBtn');
    if (clearAllBtn) {
      clearAllBtn.addEventListener('mousedown', (evt) => {
        evt.preventDefault();
        evt.stopPropagation();
        clearRecentTickers();
        renderTickerDropdown(el.tickerInput.value);
      });
    }
  }

  function selectTickerOption(symbol, name = '') {
    const clean = (symbol || '').trim().toUpperCase();
    if (!clean) return;
    el.tickerInput.value = clean;
    updateClearTickerBtn();
    saveRecentTicker(clean, name);
    closeTickerDropdown();
  }

  function scheduleRemoteTickerSearch(query) {
    clearTimeout(state.searchTimer);
    if (state.searchAbort) {
      state.searchAbort.abort();
      state.searchAbort = null;
    }

    const q = query.trim();
    if (!q) return;

    if (state.runtimeMode === 'browser' || !getApiBase()) {
      renderTickerDropdown(q, [], false);
      return;
    }

    const cacheKey = q.toUpperCase();
    if (state.remoteSearchCache.has(cacheKey)) {
      renderTickerDropdown(q, state.remoteSearchCache.get(cacheKey), false);
      return;
    }

    renderTickerDropdown(q, null, true);

    state.searchTimer = setTimeout(async () => {
      const controller = new AbortController();
      state.searchAbort = controller;
      try {
        const res = await fetch(
          `${getApiBase()}/api/tickers/search?q=${encodeURIComponent(q)}&limit=8`,
          { signal: controller.signal }
        );
        if (!res.ok) return;
        const data = await res.json();
        const remote = Array.isArray(data.results) ? data.results : [];
        state.remoteSearchCache.set(cacheKey, remote);
        if (state.dropdownOpen && el.tickerInput.value.trim().toUpperCase() === cacheKey) {
          renderTickerDropdown(el.tickerInput.value, remote, false);
        }
      } catch {
        if (state.dropdownOpen && el.tickerInput.value.trim().toUpperCase() === cacheKey) {
          renderTickerDropdown(el.tickerInput.value, [], false);
        }
      }
    }, 200);
  }

  function initTickerCombobox() {
    updateClearTickerBtn();

    el.tickerInput.addEventListener('focus', () => {
      el.tickerInput.select();
      openTickerDropdown();
      renderTickerDropdown('');
    });

    el.tickerInput.addEventListener('click', () => {
      if (!state.dropdownOpen) {
        openTickerDropdown();
        renderTickerDropdown('');
      }
    });

    el.tickerInput.addEventListener('input', () => {
      updateClearTickerBtn();
      state.highlightedIndex = -1;
      const q = el.tickerInput.value.trim();
      openTickerDropdown();
      if (!q) {
        renderTickerDropdown('');
      } else {
        scheduleRemoteTickerSearch(q);
      }
    });

    el.tickerInput.addEventListener('keydown', (evt) => {
      if (!state.dropdownOpen) {
        if (evt.key === 'ArrowDown') {
          openTickerDropdown();
          renderTickerDropdown(el.tickerInput.value);
          evt.preventDefault();
        }
        return;
      }

      if (evt.key === 'ArrowDown') {
        evt.preventDefault();
        if (state.dropdownItems.length > 0) {
          state.highlightedIndex = (state.highlightedIndex + 1) % state.dropdownItems.length;
          renderTickerDropdown(
            el.tickerInput.value,
            state.remoteSearchCache.get(el.tickerInput.value.trim().toUpperCase()) || null,
            false
          );
        }
      } else if (evt.key === 'ArrowUp') {
        evt.preventDefault();
        if (state.dropdownItems.length > 0) {
          state.highlightedIndex =
            (state.highlightedIndex - 1 + state.dropdownItems.length) % state.dropdownItems.length;
          renderTickerDropdown(
            el.tickerInput.value,
            state.remoteSearchCache.get(el.tickerInput.value.trim().toUpperCase()) || null,
            false
          );
        }
      } else if (evt.key === 'Enter' && state.highlightedIndex >= 0 && state.dropdownItems[state.highlightedIndex]) {
        evt.preventDefault();
        const picked = state.dropdownItems[state.highlightedIndex];
        selectTickerOption(picked.symbol, picked.name);
      } else if (evt.key === 'Escape') {
        closeTickerDropdown();
      }
    });

    el.clearTickerBtn.addEventListener('click', () => {
      el.tickerInput.value = '';
      updateClearTickerBtn();
      el.tickerInput.focus();
      openTickerDropdown();
      renderTickerDropdown('');
    });

    document.addEventListener('mousedown', (evt) => {
      if (state.dropdownOpen && !el.tickerComboboxWrap.contains(evt.target)) {
        closeTickerDropdown();
      }
    });
  }

  // --- Floating ? Tooltips ---

  function showFloatingTooltip(trigger) {
    const tip = el.floatingTooltip;
    if (!tip) return;
    const text = trigger.getAttribute('data-tooltip');
    if (!text) return;

    tip.textContent = text;
    tip.classList.remove('hidden');
    tip.setAttribute('aria-hidden', 'false');

    const rect = trigger.getBoundingClientRect();
    const tipRect = tip.getBoundingClientRect();
    const margin = 10;

    let top = rect.top - tipRect.height - margin;
    if (top < margin) {
      top = rect.bottom + margin;
    }

    let left = rect.left + rect.width / 2 - tipRect.width / 2;
    const maxLeft = window.innerWidth - tipRect.width - margin;
    left = Math.max(margin, Math.min(left, maxLeft));

    tip.style.top = `${Math.round(top)}px`;
    tip.style.left = `${Math.round(left)}px`;
  }

  function hideFloatingTooltip() {
    const tip = el.floatingTooltip;
    if (!tip) return;
    tip.classList.add('hidden');
    tip.setAttribute('aria-hidden', 'true');
  }

  function initTooltips() {
    document.querySelectorAll('.help-tip[data-tooltip]').forEach((btn) => {
      btn.addEventListener('mouseenter', () => showFloatingTooltip(btn));
      btn.addEventListener('mouseleave', hideFloatingTooltip);
      btn.addEventListener('focus', () => showFloatingTooltip(btn));
      btn.addEventListener('blur', hideFloatingTooltip);
      btn.addEventListener('click', (evt) => {
        evt.preventDefault();
        evt.stopPropagation();
        showFloatingTooltip(btn);
      });
    });

    window.addEventListener('scroll', hideFloatingTooltip, true);
    document.addEventListener('keydown', (evt) => {
      if (evt.key === 'Escape') hideFloatingTooltip();
    });
  }

  function initEvents() {
    // Load saved API base URL if present, otherwise use smart default
    let savedApi = (localStorage.getItem(STORAGE_KEY_API) || '').trim();
    if (IS_STATIC_HOST && savedApi && savedApi.includes('.github.io')) {
      localStorage.removeItem(STORAGE_KEY_API);
      savedApi = '';
    }
    if (el.apiBaseUrlInput) {
      el.apiBaseUrlInput.value = savedApi || DEFAULT_API_BASE;
    }

    el.apiBaseUrlInput?.addEventListener('change', () => {
      const cleaned = getApiBase();
      el.apiBaseUrlInput.value = cleaned;
      if (cleaned) {
        localStorage.setItem(STORAGE_KEY_API, cleaned);
      } else {
        localStorage.removeItem(STORAGE_KEY_API);
      }
      checkHealth();
    });

    el.healthBadge.addEventListener('click', () => {
      checkHealth();
    });

    el.dismissDemoBtn?.addEventListener('click', () => {
      state.demoBannerDismissed = true;
      el.demoModeBanner?.classList.add('hidden');
    });

    el.tabTicker.addEventListener('click', () => setMode('ticker'));
    el.tabCsv.addEventListener('click', () => setMode('csv'));

    document.querySelectorAll('.quick-ticker').forEach((btn) => {
      btn.addEventListener('click', () => {
        el.tickerInput.value = btn.dataset.ticker;
        updateClearTickerBtn();
        setMode('ticker');
        runTickerAnalysis();
      });
    });

    el.zThresholdSlider.addEventListener('input', () => {
      el.zThresholdValue.textContent = `${Number(el.zThresholdSlider.value).toFixed(1)}σ`;
    });

    el.csvFileInput.addEventListener('change', () => {
      const file = el.csvFileInput.files?.[0] || null;
      setSelectedFile(file);
    });

    // Drag & Drop support for CSV upload
    ['dragenter', 'dragover'].forEach((evtName) => {
      el.csvDropZone.addEventListener(evtName, (evt) => {
        evt.preventDefault();
        el.csvDropZone.classList.add('drop-active');
      });
    });
    ['dragleave', 'drop'].forEach((evtName) => {
      el.csvDropZone.addEventListener(evtName, (evt) => {
        evt.preventDefault();
        el.csvDropZone.classList.remove('drop-active');
      });
    });
    el.csvDropZone.addEventListener('drop', (evt) => {
      const file = evt.dataTransfer?.files?.[0] || null;
      if (file) {
        setSelectedFile(file);
      }
    });

    el.loadSampleBtn.addEventListener('click', loadSampleCsvAndAnalyze);
    el.emptyLoadSampleBtn.addEventListener('click', loadSampleCsvAndAnalyze);
    el.emptyAnalyzeTickerBtn.addEventListener('click', () => {
      el.tickerInput.value = 'NVDA';
      el.periodSelect.value = '6mo';
      setMode('ticker');
      runTickerAnalysis();
    });

    el.analyzeForm.addEventListener('submit', (evt) => {
      evt.preventDefault();
      if (state.mode === 'ticker') {
        runTickerAnalysis();
      } else {
        runCsvAnalysis();
      }
    });

    el.toggleBandsBtn.addEventListener('click', () => {
      state.showBands = !state.showBands;
      el.toggleBandsBtn.textContent = `Bands: ${state.showBands ? 'On' : 'Off'}`;
      el.toggleBandsBtn.classList.toggle('text-sky-300', state.showBands);
      el.toggleBandsBtn.classList.toggle('border-sky-500/30', state.showBands);
      el.toggleBandsBtn.classList.toggle('text-slate-400', !state.showBands);
      el.toggleBandsBtn.classList.toggle('border-slate-700', !state.showBands);

      if (state.chart) {
        state.chart.setDatasetVisibility(0, state.showBands);
        state.chart.setDatasetVisibility(1, state.showBands);
        state.chart.update();
      }
    });

    el.exportJsonBtn.addEventListener('click', exportCurrentJson);
    el.refreshRunsBtn.addEventListener('click', fetchRuns);
    el.dismissErrorBtn.addEventListener('click', hideError);
    el.dismissFallbackBtn.addEventListener('click', hideFallbackNotice);
  }

  // --- Boot ---

  document.addEventListener('DOMContentLoaded', () => {
    initEvents();
    initTickerCombobox();
    initTooltips();
    checkHealth();
  });
})();
