"""Centralized configuration for Tellicoo Lakehouse jobs."""

from dataclasses import dataclass
import os
from pathlib import Path


@dataclass(frozen=True)
class LakehouseConfig:
    kafka_brokers: str
    minio_endpoint: str
    minio_access_key: str
    minio_secret_key: str
    lakehouse_bucket: str
    pii_hash_salt: str
    contracts_dir: Path

    @property
    def bronze_base_path(self) -> str:
        return f"s3a://{self.lakehouse_bucket}/bronze"

    @property
    def silver_base_path(self) -> str:
        return f"s3a://{self.lakehouse_bucket}/silver"

    @property
    def gold_base_path(self) -> str:
        return f"s3a://{self.lakehouse_bucket}/gold"

    @property
    def checkpoints_base_path(self) -> str:
        return f"s3a://{self.lakehouse_bucket}/_checkpoints"


def load_config() -> LakehouseConfig:
    default_contracts = Path(__file__).resolve().parents[3] / "tellico-contracts"
    return LakehouseConfig(
        kafka_brokers=os.getenv("KAFKA_BROKERS", "localhost:29092"),
        minio_endpoint=os.getenv("MINIO_ENDPOINT", "http://localhost:9000"),
        minio_access_key=os.getenv("MINIO_ROOT_USER", "tellico_minio"),
        minio_secret_key=os.getenv("MINIO_ROOT_PASSWORD", "tellico_minio_secret"),
        lakehouse_bucket=os.getenv("MINIO_BUCKET_LAKEHOUSE", "tellico-lakehouse"),
        pii_hash_salt=os.getenv("PII_HASH_SALT", "dev-local-salt-change-in-prod"),
        contracts_dir=Path(os.getenv("CONTRACTS_DIR", str(default_contracts))),
    )
