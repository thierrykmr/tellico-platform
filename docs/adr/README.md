# Architecture Decision Records (ADRs) — Projet Tellicoo

Un **ADR (Architecture Decision Record)** capture une decision d'architecture importante, son contexte, les alternatives envisagees et ses consequences (positives et negatives).  
Contrairement a la documentation classique qui decrit *comment* le code fonctionne, un ADR explique **pourquoi** il a ete concu ainsi.

## Index des decisions

| ID | Titre | Statut | Phase |
| :--- | :--- | :--- | :--- |
| [ADR-0001](./0001-two-services-polyglot-architecture.md) | Architecture a 2 services (Polyglot Persistence REST + GraphQL) et module Paiement decouple | Accepted | Phase 1 |
| [ADR-0002](./0002-shift-left-data-contracts.md) | Data Contracts versionnes (ODCS + JSON Schema) des le debut du projet | Accepted | Phase 1 |
| [ADR-0003](./0003-acid-transactions-and-idempotent-payments.md) | Transactions ACID, decrementation atomique de stock et paiements idempotents | Accepted | Phase 1 |
| [ADR-0004](./0004-api-security-hardening-and-docker.md) | Durcissement securite API (OWASP), gestion de configuration et Docker multi-stage non-root | Accepted | Phase 1 |
| [ADR-0005](./0005-observability-three-pillars-otel-prometheus-grafana.md) | Observabilite 3 piliers (OpenTelemetry, Prometheus, Loki, Tempo, Grafana) | Accepted | Phase 2 |
| [ADR-0006](./0006-kafka-kraft-and-transactional-outbox-pattern.md) | Apache Kafka (mode KRaft) et Transactional Outbox Pattern | Accepted | Phase 3A |
| [ADR-0007](./0007-catalog-service-graphql-mongodb-minio.md) | Service `tellico-catalog` (NestJS GraphQL Code-First + MongoDB + MinIO) | Accepted | Phase 3B |
| [ADR-0008](./0008-lakehouse-medallion-spark-delta-minio.md) | Plateforme Data Lakehouse Medaillon (Apache Spark + Delta Lake + MinIO) | Accepted | Phase 4 |
| [ADR-0009](./0009-ml-recommendations-reverse-etl-and-orchestration.md) | Recommandations ML locales (Similarite Cosinus), Reverse ETL et Orchestration Medaillon | Accepted | Phase 5 |
| [ADR-0010](./0010-stateless-graphql-security-and-delta-merge-upserts.md) | Securite stateless GraphQL (`tellico-catalog`) et Upserts ACID Delta Lake (`MERGE INTO`) | Accepted | Hardening |
| [ADR-0011](./0011-monorepo-repository-strategy.md) | Consolidation en Monorepo (`tellico-platform`) avec CI filtree par chemin | Accepted | Governance |

## Regle d'evolution
- Un ADR **Accepted** ne s'edite pas pour reecrire l'histoire : si une decision change plus tard, on cree un nouvel ADR qui marque l'ancien comme **Superseded by ADR-XXXX**.
- Chaque nouvelle phase (Observabilite, Kafka, Catalog GraphQL/MongoDB, Lakehouse Spark/Delta Lake) aura ses propres ADRs.
