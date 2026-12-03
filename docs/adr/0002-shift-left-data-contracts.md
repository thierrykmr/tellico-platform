# ADR-0002 : Data Contracts versionnes des le debut (Shift-Left Data Quality)

- **Statut** : Accepted
- **Date** : 2026-12-02
- **Phase** : Phase 1 — Gouvernance & Contrats

## Contexte
Dans les architectures Event-Driven et Data Lakehouse, le mode de panne le plus frequent est la **casse silencieuse** : un developpeur backend renomme un champ ou change un type (ex. `totalPrice: "49.90"` vers `number`), et les consumers Kafka ou jobs Spark echouent des heures plus tard en production.

Par ailleurs, Tellicoo manipule des donnees personnelles (PII : `email`, `firstName`, `lastName`, `phone`, `location`) qui doivent etre pseudonymisees dans les couches analytiques (RGPD).

## Decision
Nous creons un socle centralise `tellico-contracts/` des la Phase 1, combinant :
1. **Enveloppe d'evenement standardisee** (`tellico-contracts/schemas/envelope.v1.schema.json`) incluant `eventId` (idempotence), `eventType`, `schemaVersion`, `occurredAt`, `producer` et `traceId` (correlation OpenTelemetry).
2. **JSON Schemas stricts Draft 2020-12** (`additionalProperties: false`) pour chaque evenement metier (`order.placed.v1`, `payment.completed.v1`, `catalog.product.upserted.v1`, `inventory.stock.updated.v1`, `user.registered.v1`).
3. **Fiches de gouvernance ODCS (YAML)** (`tellico-contracts/contracts/*.yaml`) definissant le `owner`, le `topic`, la politique `BACKWARD`, les SLA, les regles qualite et le tagging explicite `pii: true`.
4. **Convention financiere stricte** : tous les montants monetaires dans les evenements sont exprimes en **centimes entiers (`integer`)** accompagnes d'une devise ISO 4217 (`currency`) afin d'eliminer les erreurs d'arrondi flottant IEEE-754.

## Alternatives ecartees
- **Schemas implicites (infere a la volee par Spark `inferSchema`)** : fragile, couteux en I/O, aucune protection contre les regressions, aucune tracabilite PII.
- **Protobuf des le jour 1** : tres performant, mais ajoute une etape de generation de code moins lisible pour l'apprentissage initial que JSON Schema + YAML ODCS.

## Consequences
- **Positives** :
  - Contrat unique partage entre `tellico-core`, `tellico-catalog`, Kafka Schema Registry et `tellico-data` (Spark).
  - Automatisation future de la pseudonymisation RGPD en couche Silver a partir des tags `pii: true`.
- **Negatives / Trade-offs** :
  - Discipline requise : toute modification cassante impose un nouveau schema `v2` (compatibilite `BACKWARD`).
