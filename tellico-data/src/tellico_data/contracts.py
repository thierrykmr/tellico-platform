"""Data Contract reader driving Shift-Left PII pseudonymization and quality checks."""

from __future__ import annotations

from dataclasses import dataclass
import hashlib
import logging
from pathlib import Path
from typing import Any
import yaml

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class DataContractSpec:
    contract_id: str
    version: str
    topic: str
    pii_fields: tuple[str, ...]
    quality_rules: tuple[dict[str, str], ...]


def load_contract(contract_path: Path) -> DataContractSpec:
    """Parse an ODCS YAML contract file and extract PII fields and quality rules."""
    # Catch missing or malformed contract files with a clear governance error
    try:
        raw: dict[str, Any] = yaml.safe_load(contract_path.read_text(encoding="utf-8"))
    except (OSError, yaml.YAMLError) as exc:
        logger.error("Failed to load Data Contract at %s: %s", contract_path, exc)
        raise RuntimeError(f"Invalid Data Contract file: {contract_path}") from exc

    fields = raw.get("fields", {})
    pii_fields = tuple(
        field_name
        for field_name, meta in fields.items()
        if isinstance(meta, dict) and meta.get("pii") is True
    )
    quality_rules = tuple(raw.get("qualityRules", []))

    return DataContractSpec(
        contract_id=str(raw["id"]),
        version=str(raw["version"]),
        topic=str(raw["topic"]),
        pii_fields=pii_fields,
        quality_rules=quality_rules,
    )


def pseudonymize_value(value: str | None, salt: str) -> str | None:
    """Apply deterministic salted SHA-256 hashing for GDPR PII pseudonymization."""
    if value is None or value == "":
        return value
    digest = hashlib.sha256(f"{salt}:{value}".encode("utf-8")).hexdigest()
    return digest


def pseudonymize_record(
    record: dict[str, Any],
    pii_fields: tuple[str, ...],
    salt: str,
) -> dict[str, Any]:
    """Return a copy of a record with every contract-marked PII field pseudonymized."""
    sanitized = dict(record)
    for field in pii_fields:
        if field in sanitized and sanitized[field] is not None:
            sanitized[field] = pseudonymize_value(str(sanitized[field]), salt)
    return sanitized
