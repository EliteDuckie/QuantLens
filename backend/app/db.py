from __future__ import annotations

import json
import logging
import os
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, AsyncIterator, Sequence

import asyncpg
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException

logger = logging.getLogger("quantlens.db")

BACKEND_DIR = Path(__file__).resolve().parents[1]
load_dotenv(BACKEND_DIR / ".env")
load_dotenv()

DEFAULT_DATABASE_URL = "postgresql://postgres:postgres@localhost:5432/quantlens"

_pool: asyncpg.Pool | None = None


def get_database_url() -> str:
    return os.getenv("DATABASE_URL", DEFAULT_DATABASE_URL)


async def _init_connection(conn: asyncpg.Connection) -> None:
    await conn.set_type_codec(
        "jsonb",
        encoder=json.dumps,
        decoder=json.loads,
        schema="pg_catalog",
    )


async def create_db_pool() -> asyncpg.Pool:
    min_size = int(os.getenv("DB_POOL_MIN_SIZE", "2"))
    max_size = int(os.getenv("DB_POOL_MAX_SIZE", "10"))
    return await asyncpg.create_pool(
        dsn=get_database_url(),
        min_size=min_size,
        max_size=max_size,
        command_timeout=30,
        timeout=3,
        init=_init_connection,
    )


async def get_pool() -> asyncpg.Pool:
    global _pool
    if _pool is None:
        try:
            _pool = await create_db_pool()
        except Exception as exc:
            logger.error("Failed to connect to PostgreSQL: %s", exc)
            raise HTTPException(
                status_code=503,
                detail=f"Database unavailable: {exc}",
            ) from exc
    return _pool


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    global _pool
    try:
        _pool = await create_db_pool()
        app.state.db_pool = _pool
        logger.info("PostgreSQL connection pool initialized.")
    except Exception as exc:
        # Allow the app to boot so /api/health can report DB connectivity status.
        _pool = None
        app.state.db_pool = None
        logger.warning(
            "PostgreSQL pool could not be initialized on startup (%s). "
            "Will retry lazily on incoming requests.",
            exc,
        )

    try:
        yield
    finally:
        if _pool is not None:
            await _pool.close()
            _pool = None
            app.state.db_pool = None
            logger.info("PostgreSQL connection pool closed.")


async def check_db_health() -> tuple[bool, str | None]:
    try:
        pool = await get_pool()
        async with pool.acquire() as conn:
            val = await conn.fetchval("SELECT 1")
            return (val == 1, None if val == 1 else "Unexpected health check result")
    except HTTPException as exc:
        return (False, str(exc.detail))
    except Exception as exc:
        return (False, str(exc))


def parse_timestamp(ts_str: str) -> datetime:
    """Parse YYYY-MM-DD or ISO-8601 timestamp string into a UTC-aware datetime."""
    cleaned = ts_str.strip()
    if cleaned.endswith("Z"):
        cleaned = cleaned[:-1] + "+00:00"
    dt = datetime.fromisoformat(cleaned)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    else:
        dt = dt.astimezone(timezone.utc)
    return dt


def format_timestamp(dt: datetime) -> str:
    """Format a UTC datetime concisely (YYYY-MM-DD when midnight, else ISO-8601)."""
    dt_utc = dt.astimezone(timezone.utc)
    if (
        dt_utc.hour == 0
        and dt_utc.minute == 0
        and dt_utc.second == 0
        and dt_utc.microsecond == 0
    ):
        return dt_utc.date().isoformat()
    return dt_utc.isoformat()


async def upsert_dataset_and_points(
    pool: asyncpg.Pool,
    source_type: str,
    symbol: str,
    points: Sequence[tuple[datetime, float]],
) -> int:
    """Create or reuse a dataset row and upsert all price points in one transaction."""
    async with pool.acquire() as conn:
        async with conn.transaction():
            if source_type == "ticker":
                row = await conn.fetchrow(
                    """
                    INSERT INTO datasets (source_type, symbol)
                    VALUES ($1, $2)
                    ON CONFLICT (symbol) WHERE source_type = 'ticker'
                    DO UPDATE SET symbol = EXCLUDED.symbol
                    RETURNING id
                    """,
                    source_type,
                    symbol,
                )
            else:
                row = await conn.fetchrow(
                    """
                    INSERT INTO datasets (source_type, symbol)
                    VALUES ($1, $2)
                    RETURNING id
                    """,
                    source_type,
                    symbol,
                )

            dataset_id: int = int(row["id"])

            if points:
                await conn.executemany(
                    """
                    INSERT INTO price_points (dataset_id, ts, close_value)
                    VALUES ($1, $2, $3)
                    ON CONFLICT (dataset_id, ts)
                    DO UPDATE SET close_value = EXCLUDED.close_value
                    """,
                    [(dataset_id, ts, float(val)) for ts, val in points],
                )

            return dataset_id


async def store_analysis_run(
    pool: asyncpg.Pool,
    dataset_id: int,
    window_size: int,
    z_threshold: float,
    execution_time_ms: float,
    summary: dict[str, Any],
    anomalies: Sequence[dict[str, Any]],
) -> tuple[int, datetime]:
    """Persist an analysis run and all detected anomalies atomically."""
    async with pool.acquire() as conn:
        async with conn.transaction():
            run_row = await conn.fetchrow(
                """
                INSERT INTO analysis_runs (
                    dataset_id,
                    window_size,
                    z_threshold,
                    execution_time_ms,
                    summary_json
                )
                VALUES ($1, $2, $3, $4, $5::jsonb)
                RETURNING id, created_at
                """,
                dataset_id,
                window_size,
                z_threshold,
                execution_time_ms,
                summary,
            )

            run_id: int = int(run_row["id"])
            created_at: datetime = run_row["created_at"]

            if anomalies:
                anomaly_records = [
                    (
                        run_id,
                        parse_timestamp(str(a["timestamp"])),
                        float(a["value"]),
                        float(a["z_score"]),
                        None
                        if a.get("daily_return_pct") is None
                        else float(a["daily_return_pct"]),
                    )
                    for a in anomalies
                ]
                await conn.executemany(
                    """
                    INSERT INTO anomalies (run_id, ts, value, z_score, pct_return)
                    VALUES ($1, $2, $3, $4, $5)
                    """,
                    anomaly_records,
                )

            return run_id, created_at


async def list_runs(
    pool: asyncpg.Pool,
    limit: int = 50,
    offset: int = 0,
) -> list[dict[str, Any]]:
    async with pool.acquire() as conn:
        rows = await conn.fetch(
            """
            SELECT
                r.id,
                r.dataset_id,
                d.source_type,
                d.symbol,
                r.window_size,
                r.z_threshold,
                r.execution_time_ms,
                r.summary_json,
                r.created_at,
                COUNT(a.id) AS anomaly_count
            FROM analysis_runs r
            JOIN datasets d ON d.id = r.dataset_id
            LEFT JOIN anomalies a ON a.run_id = r.id
            GROUP BY r.id, d.source_type, d.symbol
            ORDER BY r.created_at DESC, r.id DESC
            LIMIT $1 OFFSET $2
            """,
            limit,
            offset,
        )

    return [
        {
            "id": int(row["id"]),
            "dataset_id": int(row["dataset_id"]),
            "source_type": row["source_type"],
            "symbol": row["symbol"],
            "window_size": int(row["window_size"]),
            "z_threshold": float(row["z_threshold"]),
            "execution_time_ms": float(row["execution_time_ms"]),
            "anomaly_count": int(row["anomaly_count"]),
            "summary": row["summary_json"],
            "created_at": row["created_at"].isoformat(),
        }
        for row in rows
    ]


async def get_run_detail(pool: asyncpg.Pool, run_id: int) -> dict[str, Any] | None:
    async with pool.acquire() as conn:
        run_row = await conn.fetchrow(
            """
            SELECT
                r.id,
                r.dataset_id,
                d.source_type,
                d.symbol,
                r.window_size,
                r.z_threshold,
                r.execution_time_ms,
                r.summary_json,
                r.created_at
            FROM analysis_runs r
            JOIN datasets d ON d.id = r.dataset_id
            WHERE r.id = $1
            """,
            run_id,
        )
        if run_row is None:
            return None

        anomaly_rows = await conn.fetch(
            """
            SELECT id, ts, value, z_score, pct_return
            FROM anomalies
            WHERE run_id = $1
            ORDER BY ts ASC, id ASC
            """,
            run_id,
        )

        point_rows = await conn.fetch(
            """
            SELECT ts, close_value
            FROM price_points
            WHERE dataset_id = $1
            ORDER BY ts ASC
            """,
            run_row["dataset_id"],
        )

    return {
        "id": int(run_row["id"]),
        "dataset_id": int(run_row["dataset_id"]),
        "source_type": run_row["source_type"],
        "symbol": run_row["symbol"],
        "window_size": int(run_row["window_size"]),
        "z_threshold": float(run_row["z_threshold"]),
        "execution_time_ms": float(run_row["execution_time_ms"]),
        "summary": run_row["summary_json"],
        "created_at": run_row["created_at"].isoformat(),
        "anomalies": [
            {
                "id": int(a["id"]),
                "timestamp": format_timestamp(a["ts"]),
                "value": float(a["value"]),
                "z_score": float(a["z_score"]),
                "pct_return": None if a["pct_return"] is None else float(a["pct_return"]),
            }
            for a in anomaly_rows
        ],
        "price_points": [
            {
                "timestamp": format_timestamp(p["ts"]),
                "value": float(p["close_value"]),
            }
            for p in point_rows
        ],
    }


async def delete_run(pool: asyncpg.Pool, run_id: int) -> bool:
    async with pool.acquire() as conn:
        deleted_id = await conn.fetchval(
            "DELETE FROM analysis_runs WHERE id = $1 RETURNING id",
            run_id,
        )
        return deleted_id is not None
