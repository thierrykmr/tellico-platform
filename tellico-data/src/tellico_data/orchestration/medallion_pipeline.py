"""Medallion DAG orchestrator with explicit Data Quality gates and fail-fast semantics."""

from __future__ import annotations

from dataclasses import dataclass
import logging
import time
from typing import Callable

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class PipelineStage:
    name: str
    action: Callable[[], dict[str, int] | None]


@dataclass(frozen=True)
class StageExecutionResult:
    stage: str
    status: str
    duration_ms: float
    metrics: dict[str, int]


class DataQualityGateError(RuntimeError):
    """Raised when Silver/Gold quality metrics breach contract thresholds."""


def evaluate_quarantine_gate(
    valid_count: int,
    quarantine_count: int,
    max_quarantine_ratio: float = 0.05,
) -> dict[str, int]:
    """Fail-fast quality gate ensuring invalid records stay below the SLA threshold."""
    total = valid_count + quarantine_count
    if total == 0:
        return {"valid": 0, "quarantine": 0}

    ratio = quarantine_count / total
    if ratio > max_quarantine_ratio:
        raise DataQualityGateError(
            f"Quarantine ratio {ratio:.2%} exceeds SLA threshold {max_quarantine_ratio:.2%}"
        )

    return {"valid": valid_count, "quarantine": quarantine_count}


def run_medallion_pipeline(stages: list[PipelineStage]) -> list[StageExecutionResult]:
    """Execute ordered Medallion DAG stages with timing, structured logging, and fail-fast."""
    results: list[StageExecutionResult] = []

    for stage in stages:
        start = time.perf_counter()
        logger.info("Starting Medallion stage: %s", stage.name)

        # Catch stage exceptions, log structured failure context, and halt downstream stages
        try:
            metrics = stage.action() or {}
            elapsed_ms = round((time.perf_counter() - start) * 1000, 2)
            results.append(
                StageExecutionResult(
                    stage=stage.name,
                    status="SUCCESS",
                    duration_ms=elapsed_ms,
                    metrics=metrics,
                )
            )
            logger.info(
                "Completed stage '%s' in %.2f ms (metrics=%s)",
                stage.name,
                elapsed_ms,
                metrics,
            )
        except Exception as exc:
            elapsed_ms = round((time.perf_counter() - start) * 1000, 2)
            logger.error(
                "Stage '%s' failed after %.2f ms: %s", stage.name, elapsed_ms, exc
            )
            raise

    return results
