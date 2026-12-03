"""Silver layer: GDPR-compliant user pseudonymization driven by tellico-contracts."""

from __future__ import annotations

import logging
from typing import Any
from tellico_data.config import LakehouseConfig, load_config
from tellico_data.contracts import load_contract, pseudonymize_record
from tellico_data.spark_session import build_spark_session

logger = logging.getLogger(__name__)


def pseudonymize_user_records(
    records: list[dict[str, Any]],
    config: LakehouseConfig,
) -> list[dict[str, Any]]:
    """Pseudonymize all fields flagged pii: true in user.registered.v1.yaml."""
    contract_path = config.contracts_dir / "contracts" / "user.registered.v1.yaml"
    contract = load_contract(contract_path)
    return [
        pseudonymize_record(rec, contract.pii_fields, config.pii_hash_salt)
        for rec in records
    ]


def run_silver_users_gdpr_job(config: LakehouseConfig) -> None:
    """Read Bronze user events and pseudonymize PII columns using the ODCS Data Contract."""
    from pyspark.sql import functions as F  # type: ignore[import-not-found]  # pyright: ignore[reportMissingImports]
    from pyspark.sql.types import IntegerType, StringType, StructField, StructType  # type: ignore[import-not-found]  # pyright: ignore[reportMissingImports]

    contract_path = config.contracts_dir / "contracts" / "user.registered.v1.yaml"
    contract = load_contract(contract_path)

    spark = build_spark_session("tellico-silver-users-gdpr", config)

    user_payload_schema = StructType(
        [
            StructField("userId", IntegerType(), False),
            StructField("email", StringType(), False),
            StructField("firstName", StringType(), True),
            StructField("lastName", StringType(), True),
            StructField("phone", StringType(), True),
            StructField("location", StringType(), True),
            StructField("role", StringType(), False),
            StructField("registeredAt", StringType(), False),
        ]
    )

    bronze_df = (
        spark.read.format("delta")
        .load(f"{config.bronze_base_path}/events")
        .filter(F.col("kafka_topic") == contract.topic)
    )

    users_df = bronze_df.select(
        F.from_json(
            F.get_json_object(F.col("raw_json"), "$.payload"), user_payload_schema
        ).alias("u")
    ).select("u.*")

    for pii_col in contract.pii_fields:
        if pii_col in users_df.columns:
            users_df = users_df.withColumn(
                pii_col,
                F.when(
                    F.col(pii_col).isNotNull() & (F.col(pii_col) != ""),
                    F.sha2(F.concat_ws(":", F.lit(config.pii_hash_salt), F.col(pii_col)), 256),
                ).otherwise(F.col(pii_col)),
            )

    users_df.dropDuplicates(["userId"]).write.format("delta").mode("overwrite").save(
        f"{config.silver_base_path}/users"
    )
    logger.info(
        "Silver GDPR users job completed (pseudonymized fields: %s)",
        ", ".join(contract.pii_fields),
    )


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    run_silver_users_gdpr_job(load_config())
