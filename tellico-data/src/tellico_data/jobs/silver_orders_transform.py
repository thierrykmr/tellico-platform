"""Silver layer: Orders transformation with contract validation, deduplication, and quarantine."""

from __future__ import annotations

import logging
from typing import Any
from tellico_data.config import LakehouseConfig, load_config
from tellico_data.spark_session import build_spark_session

logger = logging.getLogger(__name__)


def split_valid_and_quarantine_orders(
    events: list[dict[str, Any]],
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """
    Validate parsed order.placed.v1 envelopes against Data Contract quality rules.
    Deduplicates by eventId and routes invalid records to quarantine instead of failing.
    """
    valid: list[dict[str, Any]] = []
    quarantine: list[dict[str, Any]] = []
    seen_event_ids: set[str] = set()

    for event in events:
        event_id = event.get("eventId")
        payload = event.get("payload") if isinstance(event.get("payload"), dict) else {}

        if not event_id:
            quarantine.append({**event, "quarantine_reason": "missing_event_id"})
            continue

        if event_id in seen_event_ids:
            continue
        seen_event_ids.add(event_id)

        total_cents = payload.get("totalAmountCents")
        items = payload.get("items")

        if not isinstance(total_cents, int) or total_cents < 0:
            quarantine.append(
                {**event, "quarantine_reason": "invalid_total_amount_cents"}
            )
            continue

        if not isinstance(items, list) or len(items) == 0:
            quarantine.append({**event, "quarantine_reason": "empty_items"})
            continue

        valid.append(
            {
                "event_id": event_id,
                "cart_id": payload.get("cartId"),
                "user_id": payload.get("userId"),
                "total_amount_cents": total_cents,
                "currency": payload.get("currency", "EUR"),
                "ordered_at": payload.get("orderedAt"),
                "items": items,
                "trace_id": event.get("traceId"),
            }
        )

    return valid, quarantine


def run_silver_orders_job(config: LakehouseConfig) -> None:
    """Read Bronze order events, enforce contract rules, and write Silver + Quarantine Delta tables."""
    from pyspark.sql import functions as F  # type: ignore[import-not-found]  # pyright: ignore[reportMissingImports]
    from pyspark.sql.types import (  # type: ignore[import-not-found]  # pyright: ignore[reportMissingImports]
        ArrayType,
        IntegerType,
        StringType,
        StructField,
        StructType,
    )

    spark = build_spark_session("tellico-silver-orders", config)

    order_payload_schema = StructType(
        [
            StructField("cartId", IntegerType(), False),
            StructField("userId", IntegerType(), False),
            StructField("totalAmountCents", IntegerType(), False),
            StructField("currency", StringType(), False),
            StructField("orderedAt", StringType(), False),
            StructField(
                "items",
                ArrayType(
                    StructType(
                        [
                            StructField("productId", StringType(), False),
                            StructField("quantity", IntegerType(), False),
                            StructField("unitPriceCents", IntegerType(), False),
                        ]
                    )
                ),
                False,
            ),
        ]
    )

    envelope_schema = StructType(
        [
            StructField("eventId", StringType(), False),
            StructField("eventType", StringType(), False),
            StructField("schemaVersion", StringType(), False),
            StructField("occurredAt", StringType(), False),
            StructField("producer", StringType(), False),
            StructField("traceId", StringType(), True),
            StructField("payload", order_payload_schema, False),
        ]
    )

    bronze_df = (
        spark.read.format("delta")
        .load(f"{config.bronze_base_path}/events")
        .filter(F.col("kafka_topic") == "tellico.orders.v1")
    )

    parsed_df = (
        bronze_df.withColumn(
            "envelope", F.from_json(F.col("raw_json"), envelope_schema)
        )
        .withColumn("event_id", F.col("envelope.eventId"))
        .dropDuplicates(["event_id"])
    )

    is_valid = (
        F.col("envelope.eventId").isNotNull()
        & (F.col("envelope.payload.totalAmountCents") >= 0)
        & (F.size(F.col("envelope.payload.items")) >= 1)
    )

    valid_df = parsed_df.filter(is_valid).select(
        F.col("envelope.eventId").alias("event_id"),
        F.col("envelope.payload.cartId").alias("cart_id"),
        F.col("envelope.payload.userId").alias("user_id"),
        F.col("envelope.payload.totalAmountCents").alias("total_amount_cents"),
        F.col("envelope.payload.currency").alias("currency"),
        F.to_timestamp("envelope.payload.orderedAt").alias("ordered_at"),
        F.col("envelope.payload.items").alias("items"),
        F.col("envelope.traceId").alias("trace_id"),
    )

    quarantine_df = parsed_df.filter(~is_valid).select(
        "kafka_topic",
        "kafka_partition",
        "kafka_offset",
        "raw_json",
        "ingested_at",
    )

    silver_orders_path = f"{config.silver_base_path}/orders"
    from delta.tables import DeltaTable  # type: ignore[import-not-found]  # pyright: ignore[reportMissingImports]

    # Use ACID MERGE INTO when the Silver Delta table already exists to avoid full rewrites
    if DeltaTable.isDeltaTable(spark, silver_orders_path):
        target_table = DeltaTable.forPath(spark, silver_orders_path)
        (
            target_table.alias("target")
            .merge(
                valid_df.alias("source"),
                "target.event_id = source.event_id",
            )
            .whenNotMatchedInsertAll()
            .execute()
        )
        logger.info("Incremental Delta MERGE INTO completed on %s", silver_orders_path)
    else:
        valid_df.write.format("delta").mode("overwrite").save(silver_orders_path)
        logger.info("Initial Delta Silver table created at %s", silver_orders_path)

    quarantine_df.write.format("delta").mode("append").save(
        f"{config.silver_base_path}/quarantine_orders"
    )
    logger.info("Silver orders job completed successfully")


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    run_silver_orders_job(load_config())
