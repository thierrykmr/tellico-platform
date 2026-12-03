import pytest
from tellico_data.jobs.reverse_etl_recommendations import build_graphql_update_payload
from tellico_data.ml.recommender import build_item_recommendations
from tellico_data.orchestration.medallion_pipeline import (
    DataQualityGateError,
    PipelineStage,
    evaluate_quarantine_gate,
    run_medallion_pipeline,
)


def test_cosine_recommender_ranks_by_normalized_similarity() -> None:
    orders = [
        {"items": [{"productId": "laptop"}, {"productId": "mouse"}]},
        {"items": [{"productId": "laptop"}, {"productId": "mouse"}]},
        {"items": [{"productId": "laptop"}, {"productId": "usb-hub"}]},
        {"items": [{"productId": "usb-hub"}]},
        {"items": [{"productId": "usb-hub"}]},
        {"items": [{"productId": "usb-hub"}]},
    ]

    recs = build_item_recommendations(orders, top_k=2)

    # mouse appears exclusively with laptop (2/sqrt(3*2)=0.8165) > usb-hub (1/sqrt(3*4)=0.2887)
    assert recs["laptop"][0]["product_id"] == "mouse"
    assert recs["laptop"][0]["score"] > recs["laptop"][1]["score"]
    assert recs["laptop"][1]["product_id"] == "usb-hub"


def test_reverse_etl_builds_valid_graphql_mutation_payload() -> None:
    payload = build_graphql_update_payload("prod-1", ["prod-2", "prod-3"])
    assert "updateProductRecommendations" in payload["query"]
    assert payload["variables"] == {
        "id": "prod-1",
        "recommendedProductIds": ["prod-2", "prod-3"],
    }


def test_medallion_pipeline_runs_stages_and_enforces_quality_gate() -> None:
    executed: list[str] = []

    stages = [
        PipelineStage("bronze_ingest", lambda: (executed.append("bronze") or {"rows": 100})),
        PipelineStage("silver_orders", lambda: (executed.append("silver") or {"valid": 98})),
        PipelineStage("quality_gate", lambda: evaluate_quarantine_gate(98, 2, max_quarantine_ratio=0.05)),
        PipelineStage("gold_analytics", lambda: (executed.append("gold") or {"kpis": 1})),
    ]

    results = run_medallion_pipeline(stages)
    assert [r.stage for r in results] == [
        "bronze_ingest",
        "silver_orders",
        "quality_gate",
        "gold_analytics",
    ]
    assert all(r.status == "SUCCESS" for r in results)


def test_medallion_pipeline_fails_fast_when_quarantine_ratio_exceeds_sla() -> None:
    downstream_ran = False

    def downstream() -> dict[str, int]:
        nonlocal downstream_ran
        downstream_ran = True
        return {}

    stages = [
        PipelineStage("quality_gate", lambda: evaluate_quarantine_gate(80, 20, max_quarantine_ratio=0.05)),
        PipelineStage("reverse_etl", downstream),
    ]

    with pytest.raises(DataQualityGateError):
        run_medallion_pipeline(stages)

    assert downstream_ran is False
