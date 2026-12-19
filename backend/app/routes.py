from __future__ import annotations

import math
from typing import Any

from fastapi import APIRouter, HTTPException, Query, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field, ValidationError
from starlette.datastructures import UploadFile

from app.db import (
    check_db_health,
    delete_run,
    get_pool,
    get_run_detail,
    list_runs,
    store_analysis_run,
    upsert_dataset_and_points,
)
from app.fetcher import fetch_ticker_history, parse_csv_bytes, search_tickers, temp_csv_file
from app.runner import check_engine_health, run_engine

router = APIRouter(prefix="/api", tags=["QuantLens"])

MAX_CSV_UPLOAD_BYTES = 10 * 1024 * 1024  # 10 MB


class AnalyzeJSONRequest(BaseModel):
    ticker: str = Field(..., min_length=1, max_length=32, description="Ticker symbol, e.g. AAPL")
    period: str = Field(default="6mo", description="yfinance history period, e.g. 1mo, 6mo, 1y")
    window: int = Field(default=20, ge=2, le=500, description="Rolling window size (>= 2)")
    z_threshold: float = Field(default=2.5, gt=0.0, le=20.0, description="Anomaly Z-score threshold")
    allow_fallback: bool = Field(
        default=True,
        description="Fallback to local sample CSV if yfinance is unavailable",
    )


def _parse_bool(raw: Any, default: bool = True) -> bool:
    if raw is None:
        return default
    if isinstance(raw, bool):
        return raw
    text = str(raw).strip().lower()
    if text in {"1", "true", "yes", "on"}:
        return True
    if text in {"0", "false", "no", "off"}:
        return False
    raise HTTPException(status_code=422, detail=f"Invalid boolean value: '{raw}'.")


def _parse_int(raw: Any, field_name: str, default: int, min_val: int, max_val: int) -> int:
    if raw is None or str(raw).strip() == "":
        return default
    try:
        value = int(str(raw).strip())
    except ValueError as exc:
        raise HTTPException(
            status_code=422,
            detail=f"Field '{field_name}' must be an integer.",
        ) from exc
    if value < min_val or value > max_val:
        raise HTTPException(
            status_code=422,
            detail=f"Field '{field_name}' must be between {min_val} and {max_val}.",
        )
    return value


def _parse_float(raw: Any, field_name: str, default: float, min_exclusive: float, max_val: float) -> float:
    if raw is None or str(raw).strip() == "":
        return default
    try:
        value = float(str(raw).strip())
    except ValueError as exc:
        raise HTTPException(
            status_code=422,
            detail=f"Field '{field_name}' must be a number.",
        ) from exc
    if not math.isfinite(value) or value <= min_exclusive or value > max_val:
        raise HTTPException(
            status_code=422,
            detail=f"Field '{field_name}' must be > {min_exclusive} and <= {max_val}.",
        )
    return value


@router.get("/health")
async def health_check() -> JSONResponse:
    """Verify PostgreSQL connectivity and compiled C++ engine binary availability."""
    db_ok, db_err = await check_db_health()
    engine_ok, engine_path, engine_err = check_engine_health()

    overall_ok = db_ok and engine_ok
    payload = {
        "status": "ok" if overall_ok else "degraded",
        "database": {
            "connected": db_ok,
            "error": db_err,
        },
        "engine": {
            "available": engine_ok,
            "path": engine_path,
            "error": engine_err,
        },
    }
    return JSONResponse(content=payload, status_code=200 if overall_ok else 503)


@router.post(
    "/analyze",
    openapi_extra={
        "requestBody": {
            "content": {
                "application/json": {
                    "schema": AnalyzeJSONRequest.model_json_schema(),
                },
                "multipart/form-data": {
                    "schema": {
                        "type": "object",
                        "properties": {
                            "ticker": {"type": "string", "example": "AAPL"},
                            "period": {"type": "string", "default": "6mo"},
                            "file": {"type": "string", "format": "binary"},
                            "window": {"type": "integer", "default": 20},
                            "z_threshold": {"type": "number", "default": 2.5},
                            "allow_fallback": {"type": "boolean", "default": True},
                        },
                    }
                },
            }
        }
    },
)
async def analyze(request: Request) -> dict[str, Any]:
    """Run statistical and anomaly analysis on a ticker (yfinance) or uploaded CSV.

    Accepts either `application/json` (ticker + period + window + z_threshold)
    or `multipart/form-data` (file OR ticker + period, plus window + z_threshold).
    """
    content_type = request.headers.get("content-type", "").lower()

    ticker: str | None = None
    period: str = "6mo"
    window: int = 20
    z_threshold: float = 2.5
    allow_fallback: bool = True
    uploaded_file: UploadFile | None = None

    if "application/json" in content_type:
        try:
            body = await request.json()
        except Exception as exc:
            raise HTTPException(status_code=400, detail=f"Invalid JSON body: {exc}") from exc

        try:
            parsed = AnalyzeJSONRequest.model_validate(body)
        except ValidationError as exc:
            raise HTTPException(status_code=422, detail=exc.errors()) from exc

        ticker = parsed.ticker
        period = parsed.period
        window = parsed.window
        z_threshold = parsed.z_threshold
        allow_fallback = parsed.allow_fallback

    elif "multipart/form-data" in content_type or "application/x-www-form-urlencoded" in content_type:
        form = await request.form()

        raw_ticker = form.get("ticker")
        if isinstance(raw_ticker, str) and raw_ticker.strip():
            ticker = raw_ticker.strip()

        raw_period = form.get("period")
        if isinstance(raw_period, str) and raw_period.strip():
            period = raw_period.strip()

        window = _parse_int(form.get("window"), "window", default=20, min_val=2, max_val=500)
        z_threshold = _parse_float(
            form.get("z_threshold"),
            "z_threshold",
            default=2.5,
            min_exclusive=0.0,
            max_val=20.0,
        )
        allow_fallback = _parse_bool(form.get("allow_fallback"), default=True)

        raw_file = form.get("file")
        if isinstance(raw_file, UploadFile) and raw_file.filename:
            uploaded_file = raw_file
    else:
        raise HTTPException(
            status_code=415,
            detail=(
                "Unsupported Content-Type. Use 'application/json' for ticker requests "
                "or 'multipart/form-data' for CSV uploads / form requests."
            ),
        )

    if uploaded_file is not None and ticker is not None:
        raise HTTPException(
            status_code=400,
            detail="Provide either 'ticker' or 'file', not both.",
        )
    if uploaded_file is None and ticker is None:
        raise HTTPException(
            status_code=400,
            detail="Provide either a 'ticker' symbol or an uploaded CSV 'file'.",
        )

    # 1. Fetch ticker data or parse uploaded CSV
    if uploaded_file is not None:
        raw_bytes = await uploaded_file.read(MAX_CSV_UPLOAD_BYTES + 1)
        if len(raw_bytes) > MAX_CSV_UPLOAD_BYTES:
            raise HTTPException(
                status_code=413,
                detail=f"Uploaded CSV exceeds maximum size of {MAX_CSV_UPLOAD_BYTES // (1024 * 1024)} MB.",
            )
        series_data = parse_csv_bytes(raw_bytes, filename=uploaded_file.filename or "uploaded.csv")
    else:
        assert ticker is not None
        series_data = await fetch_ticker_history(
            ticker=ticker,
            period=period,
            allow_fallback=allow_fallback,
        )

    # 2. Cache dataset & price points in PostgreSQL
    pool = await get_pool()
    dataset_id = await upsert_dataset_and_points(
        pool=pool,
        source_type=series_data.source_type,
        symbol=series_data.symbol,
        points=series_data.points,
    )

    # 3. Write temporary CSV and execute C++ numerical engine
    with temp_csv_file(series_data.points) as csv_path:
        engine_result = await run_engine(
            csv_path=csv_path,
            window=window,
            z_threshold=z_threshold,
        )

    # 4. Store run metadata + detected anomalies in PostgreSQL
    run_id, created_at = await store_analysis_run(
        pool=pool,
        dataset_id=dataset_id,
        window_size=window,
        z_threshold=z_threshold,
        execution_time_ms=float(engine_result["execution_time_ms"]),
        summary=engine_result["summary"],
        anomalies=engine_result["anomalies"],
    )

    return {
        "run_id": run_id,
        "dataset_id": dataset_id,
        "source_type": series_data.source_type,
        "symbol": series_data.symbol,
        "fallback_used": series_data.fallback_used,
        "fallback_reason": series_data.fallback_reason,
        "window_size": window,
        "z_threshold": z_threshold,
        "execution_time_ms": engine_result["execution_time_ms"],
        "created_at": created_at.isoformat(),
        "summary": engine_result["summary"],
        "series": engine_result["series"],
        "anomalies": engine_result["anomalies"],
    }


@router.get("/tickers/search")
async def ticker_search(
    q: str = Query(default="", max_length=64, description="Ticker or company search query"),
    limit: int = Query(default=8, ge=1, le=15),
) -> dict[str, Any]:
    """Autocomplete stock/ETF tickers via Yahoo Finance."""
    results = await search_tickers(query=q, limit=limit)
    return {"query": q.strip(), "results": results}


@router.get("/runs")
async def get_runs(
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
) -> dict[str, Any]:
    """List past analysis runs ordered newest first."""
    pool = await get_pool()
    runs = await list_runs(pool=pool, limit=limit, offset=offset)
    return {
        "runs": runs,
        "count": len(runs),
        "limit": limit,
        "offset": offset,
    }


@router.get("/runs/{run_id}")
async def get_run(run_id: int) -> dict[str, Any]:
    """Retrieve a specific analysis run, its anomalies, and cached price points."""
    pool = await get_pool()
    detail = await get_run_detail(pool=pool, run_id=run_id)
    if detail is None:
        raise HTTPException(status_code=404, detail=f"Analysis run {run_id} not found.")
    return detail


@router.delete("/runs/{run_id}")
async def remove_run(run_id: int) -> dict[str, Any]:
    """Delete an analysis run and its associated anomalies."""
    pool = await get_pool()
    deleted = await delete_run(pool=pool, run_id=run_id)
    if not deleted:
        raise HTTPException(status_code=404, detail=f"Analysis run {run_id} not found.")
    return {"deleted": True, "run_id": run_id}
