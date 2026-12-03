"""SparkSession factory configured for Delta Lake ACID tables and MinIO S3A."""

import logging
from typing import Any
from tellico_data.config import LakehouseConfig

logger = logging.getLogger(__name__)


def build_spark_session(app_name: str, config: LakehouseConfig) -> Any:
    """Create a SparkSession wired to Delta Lake and S3A-compatible MinIO."""
    from pyspark.sql import SparkSession  # type: ignore[import-not-found]  # pyright: ignore[reportMissingImports]

    logger.info("Initializing SparkSession '%s' with Delta Lake and MinIO S3A", app_name)

    return (
        SparkSession.builder.appName(app_name)
        .config("spark.sql.extensions", "io.delta.sql.DeltaSparkSessionExtension")
        .config(
            "spark.sql.catalog.spark_catalog",
            "org.apache.spark.sql.delta.catalog.DeltaCatalog",
        )
        .config("spark.hadoop.fs.s3a.endpoint", config.minio_endpoint)
        .config("spark.hadoop.fs.s3a.access.key", config.minio_access_key)
        .config("spark.hadoop.fs.s3a.secret.key", config.minio_secret_key)
        .config("spark.hadoop.fs.s3a.path.style.access", "true")
        .config(
            "spark.hadoop.fs.s3a.impl",
            "org.apache.hadoop.fs.s3a.S3AFileSystem",
        )
        .config("spark.sql.session.timeZone", "UTC")
        .getOrCreate()
    )
