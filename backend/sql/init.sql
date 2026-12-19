-- QuantLens Phase 2: PostgreSQL schema and indexes
-- Run with: psql -U postgres -d quantlens -f backend/sql/init.sql

CREATE TABLE IF NOT EXISTS datasets (
    id          BIGSERIAL PRIMARY KEY,
    source_type VARCHAR(32)  NOT NULL CHECK (source_type IN ('ticker', 'csv', 'local_csv')),
    symbol      VARCHAR(128) NOT NULL,
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- Deduplicate cached ticker datasets by symbol while allowing repeated CSV uploads
CREATE UNIQUE INDEX IF NOT EXISTS uq_datasets_ticker_symbol
    ON datasets (symbol)
    WHERE source_type = 'ticker';

CREATE INDEX IF NOT EXISTS idx_datasets_source_symbol
    ON datasets (source_type, symbol);

CREATE TABLE IF NOT EXISTS price_points (
    dataset_id  BIGINT           NOT NULL REFERENCES datasets(id) ON DELETE CASCADE,
    ts          TIMESTAMPTZ      NOT NULL,
    close_value DOUBLE PRECISION NOT NULL,
    PRIMARY KEY (dataset_id, ts)
);

CREATE TABLE IF NOT EXISTS analysis_runs (
    id                BIGSERIAL PRIMARY KEY,
    dataset_id        BIGINT           NOT NULL REFERENCES datasets(id) ON DELETE CASCADE,
    window_size       INTEGER          NOT NULL CHECK (window_size >= 2),
    z_threshold       DOUBLE PRECISION NOT NULL CHECK (z_threshold > 0),
    execution_time_ms DOUBLE PRECISION NOT NULL,
    summary_json      JSONB            NOT NULL,
    created_at        TIMESTAMPTZ      NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_analysis_runs_dataset_id
    ON analysis_runs (dataset_id);

CREATE INDEX IF NOT EXISTS idx_analysis_runs_created_at
    ON analysis_runs (created_at DESC);

CREATE TABLE IF NOT EXISTS anomalies (
    id         BIGSERIAL PRIMARY KEY,
    run_id     BIGINT           NOT NULL REFERENCES analysis_runs(id) ON DELETE CASCADE,
    ts         TIMESTAMPTZ      NOT NULL,
    value      DOUBLE PRECISION NOT NULL,
    z_score    DOUBLE PRECISION NOT NULL,
    pct_return DOUBLE PRECISION
);

CREATE INDEX IF NOT EXISTS idx_anomalies_run_id_ts
    ON anomalies (run_id, ts);
