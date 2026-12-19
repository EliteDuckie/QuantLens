from __future__ import annotations

import asyncio
import json
import os
import subprocess
from pathlib import Path
from typing import Any

BACKEND_DIR = Path(__file__).resolve().parents[1]
DEFAULT_TIMEOUT_SECONDS = 15.0
REQUIRED_OUTPUT_KEYS = frozenset({"summary", "execution_time_ms", "series", "anomalies"})


class EngineError(Exception):
    """Base HTTP-friendly error raised by the C++ engine runner."""

    def __init__(self, detail: str, status_code: int = 500) -> None:
        super().__init__(detail)
        self.detail = detail
        self.status_code = status_code


class EngineNotFoundError(EngineError):
    def __init__(self, detail: str) -> None:
        super().__init__(detail=detail, status_code=503)


class EngineTimeoutError(EngineError):
    def __init__(self, detail: str) -> None:
        super().__init__(detail=detail, status_code=504)


class EngineExecutionError(EngineError):
    def __init__(self, detail: str, status_code: int = 500) -> None:
        super().__init__(detail=detail, status_code=status_code)


class EngineOutputError(EngineError):
    def __init__(self, detail: str) -> None:
        super().__init__(detail=detail, status_code=502)


def _expand_platform_variants(path: Path) -> list[Path]:
    variants = [path]
    if os.name == "nt" and path.suffix.lower() != ".exe":
        variants.append(path.with_suffix(".exe"))
    return variants


def _candidate_engine_paths() -> list[Path]:
    env_bin = os.getenv("ENGINE_BIN", "").strip()
    if env_bin:
        raw = Path(env_bin)
        resolved = raw if raw.is_absolute() else (BACKEND_DIR / raw).resolve()
        return _expand_platform_variants(resolved)

    relative_defaults = [
        Path("../engine/build/quant_engine"),
        Path("../engine/build/Release/quant_engine"),
        Path("../build/quant_engine"),
        Path("../build/Release/quant_engine"),
        Path("../engine/quant_engine"),
    ]
    candidates: list[Path] = []
    for rel in relative_defaults:
        resolved = (BACKEND_DIR / rel).resolve()
        candidates.extend(_expand_platform_variants(resolved))
    return candidates


def resolve_engine_binary() -> Path:
    """Locate the compiled C++ quant_engine binary or raise EngineNotFoundError."""
    candidates = _candidate_engine_paths()
    for candidate in candidates:
        if candidate.is_file() and (os.name == "nt" or os.access(candidate, os.X_OK)):
            return candidate

    searched = ", ".join(str(p) for p in candidates)
    raise EngineNotFoundError(
        "Compiled C++ engine binary not found. Set ENGINE_BIN or build engine/ first. "
        f"Searched: {searched}"
    )


def check_engine_health() -> tuple[bool, str | None, str | None]:
    """Return (available, resolved_path, error_message) for /api/health."""
    try:
        bin_path = resolve_engine_binary()
        return (True, str(bin_path), None)
    except EngineNotFoundError as exc:
        return (False, None, exc.detail)


def _run_subprocess_sync(
    cmd: list[str],
    timeout_seconds: float,
) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        cmd,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=timeout_seconds,
        check=False,
    )


async def run_engine(
    csv_path: str | Path,
    window: int = 20,
    z_threshold: float = 2.5,
    timeout_seconds: float | None = None,
) -> dict[str, Any]:
    """Execute the C++ numerical engine on `csv_path` and return parsed JSON output."""
    bin_path = resolve_engine_binary()
    input_path = Path(csv_path)
    if not input_path.is_file():
        raise EngineExecutionError(
            f"Input CSV file does not exist: {input_path}",
            status_code=400,
        )

    effective_timeout = (
        timeout_seconds
        if timeout_seconds is not None
        else float(os.getenv("ENGINE_TIMEOUT_SECONDS", str(DEFAULT_TIMEOUT_SECONDS)))
    )

    cmd = [
        str(bin_path),
        "--input",
        str(input_path),
        "--window",
        str(window),
        "--z-threshold",
        str(z_threshold),
    ]

    try:
        proc = await asyncio.to_thread(_run_subprocess_sync, cmd, effective_timeout)
    except subprocess.TimeoutExpired as exc:
        raise EngineTimeoutError(
            f"C++ engine timed out after {effective_timeout:.1f}s."
        ) from exc
    except OSError as exc:
        raise EngineExecutionError(
            f"Failed to launch C++ engine binary '{bin_path}': {exc}",
            status_code=500,
        ) from exc

    if proc.returncode != 0:
        err_msg = (proc.stderr or proc.stdout or "Unknown engine failure").strip()
        # Exit code 1 from main.cpp typically signals validation/input errors
        status_code = 422 if "Error:" in err_msg else 500
        raise EngineExecutionError(
            f"C++ engine exited with code {proc.returncode}: {err_msg}",
            status_code=status_code,
        )

    raw_stdout = proc.stdout.strip()
    if not raw_stdout:
        raise EngineOutputError("C++ engine produced empty stdout.")

    try:
        payload = json.loads(raw_stdout)
    except json.JSONDecodeError as exc:
        snippet = raw_stdout[:300]
        raise EngineOutputError(
            f"C++ engine returned invalid JSON ({exc.msg} at pos {exc.pos}): {snippet}"
        ) from exc

    if not isinstance(payload, dict) or not REQUIRED_OUTPUT_KEYS.issubset(payload.keys()):
        missing = sorted(REQUIRED_OUTPUT_KEYS - set(payload.keys() if isinstance(payload, dict) else []))
        raise EngineOutputError(
            f"C++ engine JSON missing required keys: {', '.join(missing)}"
        )

    return payload
