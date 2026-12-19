from __future__ import annotations

import asyncio
import csv
import io
import logging
import math
import os
import re
import tempfile
from contextlib import contextmanager
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Iterator, Sequence

from app.db import format_timestamp, parse_timestamp

logger = logging.getLogger("quantlens.fetcher")

BACKEND_DIR = Path(__file__).resolve().parents[1]
DEFAULT_LOCAL_CSV_FALLBACK = BACKEND_DIR.parent / "engine" / "sample_data.csv"

VALID_PERIODS = frozenset({"1mo", "3mo", "6mo", "1y", "2y", "5y", "10y", "ytd", "max"})
TICKER_PATTERN = re.compile(r"^[A-Za-z0-9.\-^=]{1,32}$")


class DataFetchError(Exception):
    """HTTP-friendly error raised when market data or CSV input cannot be loaded."""

    def __init__(self, detail: str, status_code: int = 400) -> None:
        super().__init__(detail)
        self.detail = detail
        self.status_code = status_code


@dataclass(slots=True)
class PriceSeries:
    source_type: str
    symbol: str
    points: list[tuple[datetime, float]]
    fallback_used: bool = False
    fallback_reason: str | None = None


def _parse_flexible_timestamp(raw: str) -> datetime:
    cleaned = raw.strip()
    try:
        return parse_timestamp(cleaned)
    except ValueError:
        pass

    for fmt in ("%Y/%m/%d", "%m/%d/%Y", "%Y-%m-%d %H:%M:%S"):
        try:
            return datetime.strptime(cleaned, fmt).replace(tzinfo=timezone.utc)
        except ValueError:
            continue

    raise ValueError(f"Unrecognized timestamp format: '{raw}'")


def _normalize_points(raw_points: Sequence[tuple[datetime, float]]) -> list[tuple[datetime, float]]:
    """Deduplicate by timestamp (keeping last occurrence) and sort chronologically."""
    deduped: dict[datetime, float] = {}
    for ts, val in raw_points:
        if math.isfinite(val):
            deduped[ts] = val
    return sorted(deduped.items(), key=lambda item: item[0])


def parse_csv_text(
    text: str,
    symbol: str,
    source_type: str = "csv",
) -> PriceSeries:
    """Parse a CSV string containing `timestamp,value` (or `Date,Close`) columns."""
    cleaned_text = text.lstrip("\ufeff")
    reader = csv.reader(io.StringIO(cleaned_text))

    ts_col = 0
    val_col = 1
    header_checked = False
    parsed: list[tuple[datetime, float]] = []

    for line_num, row in enumerate(reader, start=1):
        if not row or all(not cell.strip() for cell in row):
            continue

        if not header_checked:
            header_checked = True
            lower_cells = [cell.strip().lower() for cell in row]

            # Detect named columns when a header row is present
            ts_candidates = ("timestamp", "date", "datetime", "time", "ts")
            val_candidates = ("value", "close", "adj close", "price", "close_value")

            found_ts = next((i for i, c in enumerate(lower_cells) if c in ts_candidates), None)
            found_val = next((i for i, c in enumerate(lower_cells) if c in val_candidates), None)

            if found_ts is not None and found_val is not None:
                ts_col = found_ts
                val_col = found_val
                continue

            # If second column is non-numeric, treat first non-empty row as a generic header
            if len(row) >= 2:
                try:
                    float(row[1].strip())
                except ValueError:
                    continue

        if len(row) <= max(ts_col, val_col):
            raise DataFetchError(
                f"Malformed CSV at line {line_num}: expected at least "
                f"{max(ts_col, val_col) + 1} columns.",
                status_code=400,
            )

        raw_ts = row[ts_col].strip()
        raw_val = row[val_col].strip()

        if not raw_ts or not raw_val:
            raise DataFetchError(
                f"Missing timestamp or value at CSV line {line_num}.",
                status_code=400,
            )

        try:
            ts = _parse_flexible_timestamp(raw_ts)
        except ValueError as exc:
            raise DataFetchError(
                f"Invalid timestamp at CSV line {line_num}: {exc}",
                status_code=400,
            ) from exc

        try:
            val = float(raw_val)
            if not math.isfinite(val):
                raise ValueError("non-finite")
        except ValueError as exc:
            raise DataFetchError(
                f"Invalid numeric value '{raw_val}' at CSV line {line_num}.",
                status_code=400,
            ) from exc

        parsed.append((ts, val))

    points = _normalize_points(parsed)
    if len(points) < 2:
        raise DataFetchError(
            "CSV must contain at least 2 valid data rows.",
            status_code=400,
        )

    return PriceSeries(
        source_type=source_type,
        symbol=symbol,
        points=points,
    )


def parse_csv_bytes(raw_bytes: bytes, filename: str = "uploaded.csv") -> PriceSeries:
    try:
        text = raw_bytes.decode("utf-8-sig")
    except UnicodeDecodeError as exc:
        raise DataFetchError(
            "Uploaded CSV file must be UTF-8 encoded text.",
            status_code=400,
        ) from exc

    clean_name = Path(filename or "uploaded.csv").name[:128]
    return parse_csv_text(text=text, symbol=clean_name, source_type="csv")


def resolve_fallback_csv(override_path: str | Path | None = None) -> Path | None:
    candidates: list[Path] = []
    if override_path is not None:
        candidates.append(Path(override_path))

    env_path = os.getenv("LOCAL_CSV_FALLBACK")
    if env_path:
        p = Path(env_path)
        candidates.append(p if p.is_absolute() else (BACKEND_DIR / p).resolve())

    candidates.append(DEFAULT_LOCAL_CSV_FALLBACK.resolve())

    for candidate in candidates:
        if candidate.is_file():
            return candidate
    return None


def read_local_csv(
    path: str | Path,
    symbol: str | None = None,
    source_type: str = "local_csv",
) -> PriceSeries:
    csv_path = Path(path)
    if not csv_path.is_file():
        raise DataFetchError(
            f"Local CSV file not found: {csv_path}",
            status_code=404,
        )
    text = csv_path.read_text(encoding="utf-8-sig")
    return parse_csv_text(
        text=text,
        symbol=symbol or csv_path.name,
        source_type=source_type,
    )


def _fetch_yfinance_sync(ticker: str, period: str) -> list[tuple[datetime, float]]:
    import yfinance as yf  # Imported lazily so CSV-only usage still works cleanly

    df = yf.Ticker(ticker).history(period=period, auto_adjust=True)
    if df is None or df.empty:
        raise RuntimeError(f"yfinance returned no historical data for '{ticker}' ({period}).")

    # Handle both standard single-level columns and potential MultiIndex columns
    close_series = df["Close"]
    if hasattr(close_series, "columns"):
        close_series = close_series.iloc[:, 0]

    points: list[tuple[datetime, float]] = []
    for idx, val in close_series.items():
        if val is None:
            continue
        fval = float(val)
        if not math.isfinite(fval):
            continue

        if hasattr(idx, "to_pydatetime"):
            dt = idx.to_pydatetime()
        else:
            dt = _parse_flexible_timestamp(str(idx))

        # Normalize daily bar dates to midnight UTC for consistent storage/caching
        dt_utc = datetime(dt.year, dt.month, dt.day, tzinfo=timezone.utc)
        points.append((dt_utc, fval))

    return _normalize_points(points)


async def fetch_ticker_history(
    ticker: str,
    period: str = "6mo",
    allow_fallback: bool = True,
    fallback_csv: str | Path | None = None,
) -> PriceSeries:
    """Fetch ticker price history via yfinance, with optional clean fallback to local CSV."""
    clean_ticker = ticker.strip().upper()
    clean_period = period.strip().lower()

    if not clean_ticker or not TICKER_PATTERN.match(clean_ticker):
        raise DataFetchError(
            f"Invalid ticker symbol '{ticker}'.",
            status_code=400,
        )
    if clean_period not in VALID_PERIODS:
        raise DataFetchError(
            f"Invalid period '{period}'. Allowed values: {', '.join(sorted(VALID_PERIODS))}.",
            status_code=400,
        )

    try:
        points = await asyncio.to_thread(_fetch_yfinance_sync, clean_ticker, clean_period)
        if len(points) < 2:
            raise RuntimeError(f"Insufficient history returned for '{clean_ticker}'.")

        return PriceSeries(
            source_type="ticker",
            symbol=clean_ticker,
            points=points,
            fallback_used=False,
        )
    except Exception as exc:
        logger.warning(
            "yfinance fetch failed for ticker=%s period=%s: %s",
            clean_ticker,
            clean_period,
            exc,
        )

        if allow_fallback:
            fallback_path = resolve_fallback_csv(fallback_csv)
            if fallback_path is not None:
                logger.info("Falling back to local CSV: %s", fallback_path)
                series = read_local_csv(
                    fallback_path,
                    symbol=f"{clean_ticker} (fallback: {fallback_path.name})",
                    source_type="local_csv",
                )
                series.fallback_used = True
                series.fallback_reason = str(exc)
                return series

        raise DataFetchError(
            f"Failed to fetch market data for '{clean_ticker}': {exc}",
            status_code=502,
        ) from exc


def _search_tickers_sync(query: str, limit: int) -> list[dict[str, str]]:
    import yfinance as yf

    search = yf.Search(query, max_results=limit)
    quotes = getattr(search, "quotes", None) or []
    results: list[dict[str, str]] = []
    seen: set[str] = set()

    for q in quotes:
        symbol = str(q.get("symbol") or "").strip().upper()
        if not symbol or symbol in seen:
            continue
        seen.add(symbol)
        name = str(q.get("shortname") or q.get("longname") or symbol).strip()
        exchange = str(q.get("exchDisp") or q.get("exchange") or "").strip()
        quote_type = str(q.get("quoteType") or "").strip()
        results.append(
            {
                "symbol": symbol,
                "name": name,
                "exchange": exchange,
                "type": quote_type,
            }
        )
        if len(results) >= limit:
            break

    return results


async def search_tickers(query: str, limit: int = 8) -> list[dict[str, str]]:
    """Search live ticker symbols via Yahoo Finance (returns [] cleanly if offline)."""
    cleaned = query.strip()
    if not cleaned:
        return []
    try:
        return await asyncio.to_thread(_search_tickers_sync, cleaned, limit)
    except Exception as exc:
        logger.debug("Live ticker search failed for query='%s': %s", cleaned, exc)
        return []


@contextmanager
def temp_csv_file(points: Sequence[tuple[datetime, float]]) -> Iterator[Path]:
    """Write a temporary `timestamp,value` CSV for the C++ engine and clean it up afterwards."""
    tmp = tempfile.NamedTemporaryFile(
        mode="w",
        suffix=".csv",
        prefix="quantlens_",
        delete=False,
        newline="",
        encoding="utf-8",
    )
    tmp_path = Path(tmp.name)
    try:
        writer = csv.writer(tmp)
        writer.writerow(["timestamp", "value"])
        for ts, val in points:
            writer.writerow([format_timestamp(ts), f"{val:.8f}"])
        tmp.close()
        yield tmp_path
    finally:
        if not tmp.closed:
            tmp.close()
        try:
            tmp_path.unlink(missing_ok=True)
        except OSError:
            logger.debug("Could not delete temporary CSV file %s", tmp_path)
