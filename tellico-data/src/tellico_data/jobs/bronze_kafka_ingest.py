"""Bronze layer: Spark Structured Streaming ingestion from Kafka into Delta Lake."""

import logging
from pyspark.sql import functions as F  # type: ignore[import-not-found]  # pyright: ignore[reportMissingImports]
from tellico_data.config import LakehouseConfig, load_config
from tellico_data.spark_session import build_spark_session

logger = logging.getLogger(__name__)

DEFAULT_TOPIC_PATTERN = r"tellico\..*\.v1"


def run_bronze_kafka_stream(
    config: LakehouseConfig,
    topic_pattern: str = DEFAULT_TOPIC_PATTERN,
    trigger_once: bool = False,
) -> None:
    """Stream raw Kafka event envelopes into an append-only Bronze Delta table."""
    spark = build_spark_session("tellico-bronze-kafka-ingest", config)

    raw_stream = (
        spark.readStream.format("kafka")
        .option("kafka.bootstrap.servers", config.kafka_brokers)
        .option("subscribePattern", topic_pattern)
        .option("startingOffsets", "earliest")
        .option("failOnDataLoss", "false")
        .load()
    )

    bronze_df = raw_stream.select(
        F.col("topic").alias("kafka_topic"),
        F.col("partition").alias("kafka_partition"),
        F.col("offset").alias("kafka_offset"),
        F.col("timestamp").alias("kafka_timestamp"),
        F.col("key").cast("string").alias("event_key"),
        F.col("value").cast("string").alias("raw_json"),
        F.current_timestamp().alias("ingested_at"),
        F.to_date(F.current_timestamp()).alias("ingestion_date"),
    )

    writer = (
        bronze_df.writeStream.format("delta")
        .outputMode("append")
        .partitionBy("kafka_topic", "ingestion_date")
        .option("checkpointLocation", f"{config.checkpoints_base_path}/bronze_events")
    )

    if trigger_once:
        query = writer.trigger(availableNow=True).start(
            f"{config.bronze_base_path}/events"
        )
    else:
        query = writer.trigger(processingTime="10 seconds").start(
            f"{config.bronze_base_path}/events"
        )

    logger.info("Bronze streaming query started for topic pattern: %s", topic_pattern)
    query.awaitTermination()


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    run_bronze_kafka_stream(load_config(), trigger_once=True)
