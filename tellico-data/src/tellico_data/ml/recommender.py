"""Item-to-item ML recommendation engine using Cosine Similarity on co-purchases."""

from collections import Counter, defaultdict
from itertools import combinations
import math
from typing import Any


def build_item_recommendations(
    orders: list[dict[str, Any]],
    top_k: int = 5,
    min_co_purchases: int = 1,
) -> dict[str, list[dict[str, Any]]]:
    """
    Compute top-K product recommendations per product using Cosine Similarity:
        score(A, B) = co_purchases(A, B) / sqrt(orders(A) * orders(B))

    Normalizing by individual product popularity prevents best-sellers from
    dominating every single product's recommendation list.
    """
    product_order_counts: Counter[str] = Counter()
    pair_counts: Counter[tuple[str, str]] = Counter()

    for order in orders:
        unique_products = sorted(
            {str(item["productId"]) for item in order.get("items", []) if item.get("productId")}
        )
        for pid in unique_products:
            product_order_counts[pid] += 1
        for left, right in combinations(unique_products, 2):
            pair_counts[(left, right)] += 1

    scored_neighbors: dict[str, list[dict[str, Any]]] = defaultdict(list)

    for (left, right), co_count in pair_counts.items():
        if co_count < min_co_purchases:
            continue

        denom = math.sqrt(product_order_counts[left] * product_order_counts[right])
        if denom == 0:
            continue

        score = round(co_count / denom, 4)
        scored_neighbors[left].append(
            {"product_id": right, "score": score, "co_purchases": co_count}
        )
        scored_neighbors[right].append(
            {"product_id": left, "score": score, "co_purchases": co_count}
        )

    recommendations: dict[str, list[dict[str, Any]]] = {}
    for pid, neighbors in scored_neighbors.items():
        ranked = sorted(
            neighbors,
            key=lambda item: (-item["score"], -item["co_purchases"], item["product_id"]),
        )
        recommendations[pid] = ranked[:top_k]

    return recommendations
