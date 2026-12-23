#!/usr/bin/env python3
"""Fetch real historical daily closing prices via yfinance for the GitHub Pages static demo.

Produces a compact JSON snapshot consumed by `frontend/demoDatasets.js` so visitors
on GitHub Pages can explore real multi-year stock history in the C++17 WASM engine.
"""

from __future__ import annotations

import argparse
import json
import math
from datetime import datetime, timezone
from pathlib import Path

TICKERS: list[tuple[str, str, str]] = [
    ("NVDA", "NVIDIA Corporation", "Equity"),
    ("AAPL", "Apple Inc.", "Equity"),
    ("SPY", "SPDR S&P 500 ETF Trust", "ETF"),
    ("MSFT", "Microsoft Corporation", "Equity"),
    ("TSLA", "Tesla, Inc.", "Equity"),
    ("AMZN", "Amazon.com, Inc.", "Equity"),
    ("GOOGL", "Alphabet Inc. (Class A)", "Equity"),
    ("QQQ", "Invesco QQQ Trust (Nasdaq-100)", "ETF"),
    ("META", "Meta Platforms, Inc.", "Equity"),
    ("AMD", "Advanced Micro Devices, Inc.", "Equity"),
    ("NFLX", "Netflix, Inc.", "Equity"),
    ("PLTR", "Palantir Technologies Inc.", "Equity"),
    ("JPM", "JPMorgan Chase & Co.", "Equity"),
    ("BTC-USD", "Bitcoin USD", "Crypto"),
    ("ETH-USD", "Ethereum USD", "Crypto"),
]


def fetch_symbol(symbol: str, period: str) -> list[list[object]]:
    import yfinance as yf

    df = yf.Ticker(symbol).history(period=period, auto_adjust=True)
    if df is None or df.empty:
        return []

    close = df["Close"]
    if hasattr(close, "columns"):
        close = close.iloc[:, 0]

    points: list[list[object]] = []
    seen: set[str] = set()
    for idx, val in close.items():
        if val is None:
            continue
        fval = float(val)
        if not math.isfinite(fval):
            continue
        dt_str = idx.strftime("%Y-%m-%d") if hasattr(idx, "strftime") else str(idx)[:10]
        if dt_str in seen:
            continue
        seen.add(dt_str)
        points.append([dt_str, round(fval, 4)])

    return points


def main() -> int:
    parser = argparse.ArgumentParser(description="Generate static Yahoo Finance market snapshot JSON.")
    parser.add_argument("--out", required=True, help="Output JSON file path")
    parser.add_argument("--period", default="2y", help="yfinance lookback period (default: 2y)")
    args = parser.parse_args()

    tickers_out: dict[str, dict[str, object]] = {}
    for symbol, name, kind in TICKERS:
        try:
            pts = fetch_symbol(symbol, args.period)
            if len(pts) >= 30:
                tickers_out[symbol] = {
                    "name": name,
                    "type": kind,
                    "points": pts,
                }
                print(f"[ok] {symbol}: {len(pts)} bars ({pts[0][0]} -> {pts[-1][0]})")
            else:
                print(f"[skip] {symbol}: insufficient bars ({len(pts)})")
        except Exception as exc:
            print(f"[warn] {symbol}: {exc}")

    if not tickers_out:
        print("No ticker snapshots fetched; leaving built-in fallback datasets in use.")
        return 1

    out_path = Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    payload = {
        "generated_at": datetime.now(timezone.utc).strftime("%Y-%m-%d"),
        "source": "Yahoo Finance (yfinance)",
        "period": args.period,
        "tickers": tickers_out,
    }
    out_path.write_text(json.dumps(payload, separators=(",", ":")), encoding="utf-8")
    print(f"Wrote {len(tickers_out)} ticker snapshots to {out_path} ({out_path.stat().st_size} bytes)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
