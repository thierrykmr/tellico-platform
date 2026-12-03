"""Gold layer: Business KPIs, RFM customer segmentation, and product co-purchase recommendations."""

from __future__ import annotations

from collections import Counter, defaultdict
from itertools import combinations
import logging
from typing import Any
from tellico_data.config import LakehouseConfig, load_config
from tellico_data.spark_session import build_spark_session

logger = logging.getLogger(__name__)


def compute_daily_sales_kpis(orders: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Compute daily revenue (EUR), order count, and average order value."""
    grouped: dict[str, list[int]] = defaultdict(list)
    for order in orders:
        day = str(order["ordered_at"])[:10]
        grouped[day].append(int(order["total_amount_cents"]))

    results: list[dict[str, Any]] = []
    for day in sorted(grouped.keys()):
        amounts = grouped[day]
        total_cents = sum(amounts)
        count = len(amounts)
        results.append(
            {
                "order_date": day,
                "orders_count": count,
                "revenue_cents": total_cents,
                "avg_order_value_cents": round(total_cents / count),
            }
        )
    return results


def compute_product_co_purchases(
    orders: list[dict[str, Any]],
    min_support: int = 1,
) -> list[dict[str, Any]]:
    """Compute product co-purchase pairs to feed AI recommendations in tellico-catalog."""
    pair_counts: Counter[tuple[str, str]] = Counter()
    for order in orders:
        product_ids = sorted(
            {str(item["productId"]) for item in order.get("items", [])}
        )
        for left, right in combinations(product_ids, 2):
            pair_counts[(left, right)] += 1

    return [
        {
            "product_a": left,
            "product_b": right,
            "co_purchase_count": count,
        }
        for (left, right), count in pair_counts.most_common()
        if count >= min_support
    ]


def run_gold_analytics_job(config: LakehouseConfig) -> None:
    """Build Gold Delta tables (daily_sales_kpis, customer_rfm, product_co_purchases)."""
    from pyspark.sql import functions as F  # type: ignore[import-not-found]  # pyright: ignore[reportMissingImports]

    spark = build_spark_session("tellico-gold-analytics", config)
    silver_orders = spark.read.format("delta").load(f"{config.silver_base_path}/orders")

    daily_kpis = (
        silver_orders.withColumn("order_date", F.to_date("ordered_at"))
        .groupBy("order_date", "currency")
        .agg(
            F.count("*").alias("orders_count"),
            F.sum("total_amount_cents").alias("revenue_cents"),
            F.round(F.avg("total_amount_cents")).cast("long").alias("avg_order_value_cents"),
        )
    )
    daily_kpis.write.format("delta").mode("overwrite").save(
        f"{config.gold_base_path}/daily_sales_kpis"
    )

    customer_rfm = silver_orders.groupBy("user_id").agg(
        F.max("ordered_at").alias("last_order_at"),
        F.count("*").alias("frequency"),
        F.sum("total_amount_cents").alias("monetary_cents"),
    )
    customer_rfm.write.format("delta").mode("overwrite").save(
        f"{config.gold_base_path}/customer_rfm"
    )

    exploded = silver_orders.select(
        "cart_id", F.explode("items").alias("item")
    ).select("cart_id", F.col("item.productId").alias("product_id"))

    co_purchases = (
        exploded.alias("a")
        .join(
            exploded.alias("b"),
            (F.col("a.cart_id") == F.col("b.cart_id"))
            & (F.col("a.product_id") < F.col("b.product_id")),
        )
        .groupBy(
            F.col("a.product_id").alias("product_a"),
            F.col("b.product_id").alias("product_b"),
        )
        .agg(F.count("*").alias("co_purchase_count"))
    )
    co_purchases.write.format("delta").mode("overwrite").save(
        f"{config.gold_base_path}/product_co_purchases"
    )
    logger.info("Gold analytics Delta tables generated successfully")


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    run_gold_analytics_job(load_config())
