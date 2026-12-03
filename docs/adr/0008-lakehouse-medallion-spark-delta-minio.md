# ADR-0008 : Plateforme Data Lakehouse Medaillon (Apache Spark + Delta Lake + MinIO)

- **Statut** : Accepted
- **Date** : 2026-12-03
- **Phase** : Phase 4 — Data Platform & Lakehouse (OLAP)

## Contexte
Les services operationnels `tellico-core` (MySQL) et `tellico-catalog` (MongoDB) sont optimises pour des transactions rapides (OLTP), pas pour des requetes analytiques lourdes (KPIs historiques, segmentation client RFM, calcul de matrices de recommandations IA).

Executer des requetes analytiques directement sur MySQL/MongoDB degrade la latence des clients et ne permet pas d'unifier facilement des sources heterogenes (SQL + NoSQL + flux Kafka) ni de conserver l'historique immuable des donnees (Time Travel).

## Decision
Nous creons un sous-projet dedie `tellico-data/` (Python / PySpark) implementant un **Data Lakehouse** sur **MinIO (S3-compatible)** au format **Delta Lake** selon l'**Architecture Medaillon** :

1. **Couche Bronze (`s3a://tellico-lakehouse/bronze/`)** :
   - Alimentee par **Spark Structured Streaming** depuis les topics Kafka (`tellico.orders.v1`, `tellico.payments.v1`, `tellico.catalog.v1`, `tellico.users.v1`).
   - Donnees brutes immuables (append-only), partitionnees par `ingestion_date`, avec checkpointing S3A pour garantir le *exactly-once* en ecriture Delta.
2. **Couche Silver (`s3a://tellico-lakehouse/silver/`)** :
   - **Data Contract Enforcement** : lecture dynamique des contrats dans `tellico-contracts/contracts/*.yaml`.
   - **Idempotence** : deduplication par `eventId` (enveloppe `TellicoEventEnvelopeV1`) + `MERGE INTO` Delta.
   - **Quarantaine (`silver/quarantine/`)** : toute ligne violant une regle qualite (`totalAmountCents < 0`, `items` vide, `eventId` nul) est routee vers une table Delta de quarantaine plutot que de faire echouer tout le job.
   - **Conformite RGPD** : les champs marques `pii: true` dans les contrats ODCS (`email`, `firstName`, `lastName`, `phone`, `location`) sont automatiquement pseudonymises en SHA-256 sale avant ecriture Silver.
3. **Couche Gold (`s3a://tellico-lakehouse/gold/`)** :
   - `daily_sales_kpis` : CA quotidien, volume de commandes, panier moyen.
   - `customer_rfm` : segmentation Recence / Frequence / Montant.
   - `product_co_purchases` : paires de produits achetes ensemble pour alimenter `recommendedProductIds` dans `tellico-catalog` (vision IA du `README.md`).

## Alternatives ecartees
- **Fichiers Parquet bruts sans Delta Lake** : pas de transactions ACID, pas de `MERGE INTO` (upserts/deduplication difficiles), pas de Time Travel ni de Schema Enforcement.
- **Data Warehouse cloud uniquement (BigQuery / Snowflake)** : necessite un compte cloud payant ; Delta Lake sur MinIO reproduit fidelement une architecture Lakehouse moderne 100% en local et reste directement portable vers Databricks, EMR ou Dataproc.

## Consequences
- **Positives** :
  - Separation stricte OLTP / OLAP : l'analytique et le ML n'impactent jamais MySQL ni MongoDB.
  - Pilotage reel par les Data Contracts (gouvernance PII automatisee + quarantaine).
  - Architecture portable vers le cloud en changeant uniquement l'URI S3A (`s3a://...`).
- **Negatives / Trade-offs** :
  - Apache Spark consomme davantage de RAM en local (~2 Go) ; il est donc isole dans son propre `docker-compose.yml` pour etre lance a la demande.
