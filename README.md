# QuantLens

Full-stack time-series & stock anomaly detection platform powered by a **C++17 numerical engine** (compiled natively for the FastAPI backend and to **WebAssembly** for GitHub Pages), **Python FastAPI + PostgreSQL (`asyncpg`)** backend, and an interactive **Tailwind CSS + Chart.js** web dashboard.

> **Live Interactive Demo (GitHub Pages — C++17 WebAssembly):** [https://eliteduckie.github.io/QuantLens/](https://eliteduckie.github.io/QuantLens/)

## Architecture

- **`engine/`** — Zero-dependency C++17 numerical engine computing summary statistics (mean, sample std dev, min, max, max drawdown %, simple linear regression), rolling Bollinger Bands, daily % returns, Z-score anomaly detection, and microsecond-precision execution timing (`std::chrono::high_resolution_clock`). Compiles both as a native CLI binary and as a WebAssembly module (`em++`) with Embind.
- **`backend/`** — Async FastAPI API with `asyncpg` connection pooling, `yfinance` market data fetching (with local CSV fallback), C++ subprocess runner, and PostgreSQL persistence (`datasets`, `price_points`, `analysis_runs`, `anomalies`).
- **`frontend/`** — Zero-build dark-mode interactive dashboard with Stock Ticker & CSV Upload modes, KPI summary cards, shaded Bollinger Band Chart.js plots with crimson anomaly markers, hover `?` tooltips, flagged anomalies table, Past Runs sidebar, and automatic **Browser Demo Mode** (C++17 WASM + bundled market snapshots + `localStorage` persistence) when hosted statically on GitHub Pages.

---

## GitHub Pages Deployment (C++17 WebAssembly)

The included workflow (`.github/workflows/pages.yml`) automatically:
1. Compiles and smoke-tests `engine/main.cpp` natively with `g++`.
2. Compiles the same `engine/main.cpp` to WebAssembly (`quant_engine.js` + `quant_engine.wasm`) using Emscripten.
3. Cross-verifies in Node.js that the C++17 WASM output matches the native C++17 binary identically.
4. Refreshes bundled 2-year Yahoo Finance market snapshots (with deterministic built-in fallback datasets) and deploys `frontend/` + WASM to GitHub Pages.

To enable it on GitHub: open repository **Settings → Pages** and set **Source** to **GitHub Actions**. The live dashboard will deploy to `https://eliteduckie.github.io/QuantLens/`.

---

## Quick Start (Docker)

Run PostgreSQL, the compiled C++17 engine + FastAPI backend, and the Nginx frontend with a single command.

> **Prerequisite:** Install and start [Docker Desktop](https://www.docker.com/products/docker-desktop/).  
> If you previously started a standalone Postgres container on port `5432` (e.g., `quantlens-db`), stop/remove it first so port `5432` is free:
> ```bash
> docker rm -f quantlens-db
> ```

### Start the Full Stack
```bash
docker compose up --build
```
*(Add `-d` to run in the background: `docker compose up --build -d`.)*

Once healthy, open:
- **Dashboard:** http://localhost:3000 (Nginx serves `frontend/` and proxies `/api/*` directly to `backend:8000`)
- **Backend API & Swagger Docs:** http://localhost:8000/docs
- **Health Check:** http://localhost:3000/api/health

### Teardown & Reset Commands
```bash
# Stop and remove containers (preserves PostgreSQL data volume)
docker compose down

# Stop containers AND delete the PostgreSQL volume (clean database reset; re-runs init.sql on next startup)
docker compose down -v

# View live logs when running detached
docker compose logs -f
```

### Run the C++ Engine Container Standalone (Optional)
```bash
docker build -t quantlens-engine ./engine
docker run --rm quantlens-engine
```

---

## Local Development (Without Docker)

### 1. Compile & Test the C++17 Engine (`engine/`)

**Windows (MinGW `g++` / `mingw32-make`):**
```powershell
mingw32-make -C engine
.\engine\quant_engine.exe --input .\engine\sample_data.csv --window 20 --z-threshold 2.5
```

**Linux / macOS (or CMake):**
```bash
make -C engine
./engine/quant_engine --input engine/sample_data.csv --window 20 --z-threshold 2.5

# Or with CMake:
cmake -S engine -B build
cmake --build build --config Release
./build/quant_engine --input engine/sample_data.csv --window 20 --z-threshold 2.5
```

### 2. Set Up PostgreSQL & FastAPI Backend (`backend/`)

```powershell
cd backend
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
```

Initialize PostgreSQL (local `psql` or a standalone Postgres container):
```powershell
# With local psql:
psql -U postgres -c "CREATE DATABASE quantlens;"
psql -U postgres -d quantlens -f sql/init.sql
```

Start FastAPI:
```powershell
.\.venv\Scripts\uvicorn.exe app.main:app --reload --host 127.0.0.1 --port 8000
```

### 3. Open the Web Dashboard (`frontend/`)

FastAPI automatically serves `frontend/` at **http://127.0.0.1:8000**, or you can serve `frontend/` separately in a second terminal:
```powershell
.\backend\.venv\Scripts\python.exe -m http.server 5173 --directory frontend
```
Then open **http://127.0.0.1:5173** (connected to `http://127.0.0.1:8000` by default).

---

## API Endpoints

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Verifies PostgreSQL connectivity and C++ engine binary availability |
| `POST` | `/api/analyze` | Accepts JSON (`ticker`, `period`, `window`, `z_threshold`) or `multipart/form-data` (`file` or `ticker`), caches points, runs C++, stores results |
| `GET` | `/api/runs` | Lists saved analysis runs ordered newest first |
| `GET` | `/api/runs/{run_id}` | Returns full run details, summary stats, anomalies, and cached price points |
| `DELETE` | `/api/runs/{run_id}` | Deletes a run and cascades to its anomalies |
