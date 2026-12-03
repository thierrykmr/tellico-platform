from tellico_data.jobs.gold_analytics import (
    compute_daily_sales_kpis,
    compute_product_co_purchases,
)
from tellico_data.jobs.silver_orders_transform import split_valid_and_quarantine_orders


def test_silver_orders_deduplicates_and_quarantines_invalid_records() -> None:
    events = [
        {
            "eventId": "evt-1",
            "payload": {
                "cartId": 10,
                "userId": 1,
                "totalAmountCents": 5000,
                "currency": "EUR",
                "orderedAt": "2026-12-03T10:00:00Z",
                "items": [{"productId": "p1", "quantity": 1, "unitPriceCents": 5000}],
            },
        },
        # Duplicate eventId must be dropped idempotently
        {
            "eventId": "evt-1",
            "payload": {
                "cartId": 10,
                "userId": 1,
                "totalAmountCents": 5000,
                "currency": "EUR",
                "orderedAt": "2026-12-03T10:00:00Z",
                "items": [{"productId": "p1", "quantity": 1, "unitPriceCents": 5000}],
            },
        },
        # Negative amount violates contract quality rule -> quarantine
        {
            "eventId": "evt-bad-amount",
            "payload": {
                "cartId": 11,
                "userId": 2,
                "totalAmountCents": -100,
                "currency": "EUR",
                "orderedAt": "2026-12-03T11:00:00Z",
                "items": [{"productId": "p2", "quantity": 1, "unitPriceCents": 100}],
            },
        },
        # Empty items list violates contract quality rule -> quarantine
        {
            "eventId": "evt-empty-items",
            "payload": {
                "cartId": 12,
                "userId": 3,
                "totalAmountCents": 1000,
                "currency": "EUR",
                "orderedAt": "2026-12-03T12:00:00Z",
                "items": [],
            },
        },
    ]

    valid, quarantine = split_valid_and_quarantine_orders(events)

    assert len(valid) == 1
    assert valid[0]["event_id"] == "evt-1"
    assert len(quarantine) == 2
    assert {row["quarantine_reason"] for row in quarantine} == {
        "invalid_total_amount_cents",
        "empty_items",
    }


def test_gold_daily_sales_kpis_and_co_purchases() -> None:
    silver_orders = [
        {
            "ordered_at": "2026-12-03T09:00:00Z",
            "total_amount_cents": 3000,
            "items": [{"productId": "p1"}, {"productId": "p2"}],
        },
        {
            "ordered_at": "2026-12-03T15:00:00Z",
            "total_amount_cents": 7000,
            "items": [{"productId": "p1"}, {"productId": "p2"}, {"productId": "p3"}],
        },
    ]

    kpis = compute_daily_sales_kpis(silver_orders)
    assert kpis == [
        {
            "order_date": "2026-12-03",
            "orders_count": 2,
            "revenue_cents": 10000,
            "avg_order_value_cents": 5000,
        }
    ]

    co_purchases = compute_product_co_purchases(silver_orders, min_support=2)
    assert co_purchases == [
        {"product_a": "p1", "product_b": "p2", "co_purchase_count": 2}
    ]
