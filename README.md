# Tellicoo Platform — E-Commerce Event-Driven, Observability & Data Lakehouse

Plateforme e-commerce moderne construite selon les meilleures pratiques **Software Architecture** et **Data Engineering** :
- **Polyglot Persistence (2 services)** : `tellico-core` (NestJS REST + MySQL 8 ACID) et `tellico-catalog` (NestJS GraphQL Code-First + MongoDB 7 + stockage objet S3).
- **Event-Driven Backbone** : Apache Kafka (mode KRaft) + **Transactional Outbox Pattern** + Dead Letter Queue.
- **Shift-Left Data Governance** : **Data Contracts** versionnes (`tellico-contracts/`, ODCS + JSON Schema Draft 2020-12) avec tagging PII RGPD.
- **Observabilite 3 piliers** : OpenTelemetry (traces distribuees), Prometheus (metriques RED + business), Grafana Tempo, Grafana Loki, Pino JSON avec redaction PII et dashboard Grafana pre-provisionne.
- **Data Lakehouse Medaillon & IA locale** : Apache Spark + Delta Lake ACID (`MERGE INTO`) sur S3 (`Bronze -> Silver RGPD/Quarantaine -> Gold KPIs/RFM/Co-achats`), moteur de recommandation par **similarite cosinus** et **Reverse ETL** vers GraphQL.

## Architecture globale

```mermaid
flowchart TD
    Client["Client Web / Mobile"] -->|REST| Core["tellico-back (NestJS REST + MySQL 8)"]
    Client -->|GraphQL| Catalog["tellico-catalog (NestJS GraphQL + MongoDB 7)"]

    Core -->|"Transactional Outbox"| Kafka["Apache Kafka 3.9 (KRaft)"]
    Catalog -->|"catalog.product.upserted"| Kafka

    Kafka -->|"Spark Structured Streaming"| Bronze["Delta Bronze (S3)"]
    Bronze -->|"Contract Validation + MERGE INTO + GDPR PII Hash"| Silver["Delta Silver + Quarantine"]
    Silver -->|"KPIs + RFM + Cosine ML Recommender"| Gold["Delta Gold (S3)"]
    Gold -->|"Reverse ETL (x-internal-api-key)"| Catalog

    Core -->|"OTLP + /metrics"| Obs["Observability (OTel, Prometheus, Tempo, Loki, Grafana)"]
    Catalog -->|"/metrics"| Obs
```

## Structure du Monorepo

| Dossier | Role | Stack principale | Tests |
| :--- | :--- | :--- | :--- |
| `tellico-back/` | Core Commerce (Auth, Users, Cart, Orders ACID, Payment idempotent, Outbox) | NestJS 11, TypeORM, MySQL 8, KafkaJS, OTel, Pino, Prometheus | Jest (`npm test`) |
| `tellico-catalog/` | Catalogue polymorphe & serving recommandations | NestJS 11, GraphQL Code-First, MongoDB 7, S3 (`pgsty/silo`), JWT/API Key Guards | Jest (`npm test`) |
| `tellico-data/` | Plateforme Data Lakehouse Medaillon, ML Cosinus, Reverse ETL & DAG | PySpark 3.5, Delta Lake 3.2, S3A, PyYAML | Pytest (`pytest -v`) |
| `tellico-contracts/` | Data Contracts ODCS & JSON Schemas v1 (gouvernance PII & qualite) | YAML ODCS, JSON Schema 2020-12 | Valides par `tellico-data` |
| `docs/adr/` | **11 Architecture Decision Records** expliquant chaque choix | Markdown | — |

## Demarrage rapide (Local Docker)

### 1. Core + Streaming (Kafka) + Observabilite (Grafana/Prometheus/Tempo/Loki)
```powershell
cd tellico-back
Copy-Item .env.example .env
$env:DB_SYNCHRONIZE='true'; $env:KAFKA_ENABLED='true'; $env:OTEL_ENABLED='true'
docker compose --profile streaming --profile observability up -d --build
```

### 2. Catalog (GraphQL + MongoDB + S3)
```powershell
cd tellico-catalog
Copy-Item .env.example .env
$env:KAFKA_ENABLED='true'
docker compose up -d --build
```

### 3. Lakehouse Spark + Delta Lake (Bronze -> Silver MERGE -> Gold)
```powershell
cd tellico-data
docker compose build
docker compose run --rm spark-job /bin/sh -c "mkdir -p /tmp/ivy2-spark/cache && /opt/spark/bin/spark-submit --packages io.delta:delta-spark_2.12:3.2.1,org.apache.spark:spark-sql-kafka-0-10_2.12:3.5.3,org.apache.hadoop:hadoop-aws:3.3.4 --conf spark.jars.ivy=/tmp/ivy2-spark src/tellico_data/jobs/bronze_kafka_ingest.py"
```

## Interfaces locales
- **Swagger (`tellico-core`)** : http://localhost:3009/api/docs
- **GraphQL (`tellico-catalog`)** : http://localhost:3010/graphql
- **Kafka UI** : http://localhost:8085
- **Grafana** : http://localhost:3000 (`admin` / `admin`)
- **Prometheus** : http://localhost:9090
- **Console S3 (`pgsty/silo`)** : http://localhost:9011

## Architecture Decision Records (ADRs)
Consultez l'index complet des 11 decisions d'architecture dans [docs/adr/README.md](./docs/adr/README.md).
