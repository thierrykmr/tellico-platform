# tellico-data — Tellicoo Lakehouse Platform

Plateforme analytique et IA du projet Tellicoo basee sur **Apache Spark + Delta Lake + MinIO (S3A)** suivant l'**Architecture Medaillon (Bronze -> Silver -> Gold)**.

## Couches Medaillon
1. **Bronze (`bronze_kafka_ingest.py`)** : ingestion Spark Structured Streaming des topics Kafka (`tellico.orders.v1`, `tellico.payments.v1`, `tellico.catalog.v1`, `tellico.users.v1`) vers `s3a://tellico-lakehouse/bronze/events` (append-only, partitionne par topic et date).
2. **Silver (`silver_orders_transform.py`, `silver_users_gdpr.py`)** :
   - Deduplication idempotente sur `eventId`.
   - Validation contre `tellico-contracts/` et routage des anomalies vers `s3a://tellico-lakehouse/silver/quarantine_orders`.
   - Pseudonymisation RGPD automatique (SHA-256 sale) des colonnes marquees `pii: true` dans `tellico-contracts/contracts/user.registered.v1.yaml`.
3. **Gold (`gold_analytics.py`)** :
   - `daily_sales_kpis` (CA, volume, panier moyen).
   - `customer_rfm` (Recence, Frequence, Montant).
   - `product_co_purchases` (paires de co-achats pour alimenter les recommandations produits de `tellico-catalog`).

## Execution locale avec Docker
```powershell
cd tellico-data
docker compose run --rm spark-job
```

## Tests unitaires
```powershell
pytest -v
```
