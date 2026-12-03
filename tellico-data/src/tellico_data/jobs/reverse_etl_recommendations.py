"""Reverse ETL job: pushes Gold ML product recommendations back into tellico-catalog GraphQL."""

from __future__ import annotations

import json
import logging
import os
from typing import Any
from urllib.error import URLError
from urllib.request import Request, urlopen

logger = logging.getLogger(__name__)

UPDATE_RECOMMENDATIONS_MUTATION = """
mutation UpdateProductRecommendations($id: ID!, $recommendedProductIds: [ID!]!) {
  updateProductRecommendations(id: $id, recommendedProductIds: $recommendedProductIds) {
    id
    recommendedProductIds
  }
}
""".strip()


def build_graphql_update_payload(
    product_id: str,
    recommended_product_ids: list[str],
) -> dict[str, Any]:
    """Build a GraphQL mutation payload for tellico-catalog."""
    return {
        "query": UPDATE_RECOMMENDATIONS_MUTATION,
        "variables": {
            "id": product_id,
            "recommendedProductIds": recommended_product_ids,
        },
    }


def push_recommendations_to_catalog(
    recommendations: dict[str, list[dict[str, Any]]],
    catalog_graphql_url: str | None = None,
    timeout_seconds: int = 10,
) -> dict[str, int]:
    """Push computed top-K recommendations to tellico-catalog via GraphQL."""
    endpoint = catalog_graphql_url or os.getenv(
        "CATALOG_GRAPHQL_URL", "http://localhost:3010/graphql"
    )
    internal_api_key = os.getenv("CATALOG_INTERNAL_API_KEY", "")
    headers = {"Content-Type": "application/json"}
    if internal_api_key:
        headers["x-internal-api-key"] = internal_api_key

    succeeded = 0
    failed = 0

    for product_id, neighbors in recommendations.items():
        rec_ids = [item["product_id"] for item in neighbors]
        payload = json.dumps(build_graphql_update_payload(product_id, rec_ids)).encode(
            "utf-8"
        )
        request = Request(
            endpoint,
            data=payload,
            headers=headers,
            method="POST",
        )

        # Catch network or GraphQL errors per product so one missing ID never halts the batch
        try:
            with urlopen(request, timeout=timeout_seconds) as response:
                body = json.loads(response.read().decode("utf-8"))
                if body.get("errors"):
                    failed += 1
                    logger.warning(
                        "Catalog GraphQL returned errors for product %s: %s",
                        product_id,
                        body["errors"],
                    )
                else:
                    succeeded += 1
        except (URLError, TimeoutError, ValueError) as exc:
            failed += 1
            logger.error(
                "Reverse ETL failed for product %s against %s: %s",
                product_id,
                endpoint,
                exc,
            )

    logger.info(
        "Reverse ETL recommendations completed (succeeded=%d, failed=%d)",
        succeeded,
        failed,
    )
    return {"succeeded": succeeded, "failed": failed}
