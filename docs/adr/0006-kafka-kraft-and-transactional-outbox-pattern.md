# ADR-0006 : Apache Kafka (mode KRaft) et Transactional Outbox Pattern

- **Statut** : Accepted
- **Date** : 2026-12-02
- **Phase** : Phase 3A — Event Streaming Backbone

## Contexte
Lorsque `tellico-core` enregistre une commande (`orderCart`) ou capture un paiement (`processPayment`), il doit notifier d'autres composants (`tellico-catalog` pour la mise a jour du stock, `tellico-data` / Spark pour le Lakehouse, futurs workers de notification/facturation).

Publier directement sur Kafka juste apres un `repository.save()` en base MySQL cree le **probleme du Dual-Write** :
- Si MySQL commit mais que Kafka est temporairement indisponible -> l'evenement est definitivement perdu (stock desynchronise, commande absente du Data Lake).
- Si Kafka publie mais que la transaction MySQL rollback -> un evenement "fantome" est consomme par le reste du systeme.

## Decision
1. **Apache Kafka en mode KRaft (`apache/kafka:3.9.0`)** dans `docker-compose.yml` sous le profil `streaming`, accompagne de **Kafka UI** (port `8080`) pour inspecter les topics, partitions et messages. Le mode KRaft elimine ZooKeeper (architecture standard Kafka 3.3+/4.0).
2. **Transactional Outbox Pattern** (`src/messaging/`) :
   - Table `outbox_events` (`OutboxEventEntity`) dans MySQL.
   - `OutboxService.enqueue(manager, ...)` ecrit l'evenement dans `outbox_events` en utilisant le meme `EntityManager` que la transaction metier (`orderCart`, `processPayment`). L'ecriture metier et l'ecriture de l'evenement sont donc **atomiques** (tout commit ou tout rollback).
   - `OutboxRelayService` lit periodiquement les evenements `PENDING`, les encapsule dans l'enveloppe standard `TellicoEventEnvelopeV1` (`tellico-contracts/schemas/envelope.v1.schema.json`) avec le `traceId` OpenTelemetry capture au moment de la transaction, puis publie sur Kafka avec `key = aggregateId` (garantissant l'ordre des messages par entite dans une partition).
   - Apres 5 echecs consecutifs, l'evenement passe en statut `DEAD_LETTER` pour analyse sans bloquer la file.
3. **Activation opt-in (`KAFKA_ENABLED=true`)** : permet de lancer les tests unitaires et le developpement de base sans broker actif.

## Alternatives ecartees
- **Publication Kafka directe dans le service metier** : exposee au probleme du Dual-Write (perte de donnees ou evenements fantomes).
- **CDC Debezium sur le binlog MySQL des le jour 1** : excellent pattern en entreprise, mais ajoute Kafka Connect + configuration binlog MySQL + connecteur Debezium. L'Outbox Pattern en TypeScript enseigne directement la mecanique transactionnelle, les retries et la DLQ avec une empreinte RAM tres legere.

## Consequences
- **Positives** :
  - Garantie de livraison **At-Least-Once** sans perte d'evenement.
  - Conservation de l'ordre des evenements par `aggregateId` (cle de partition Kafka).
  - Propagation du `traceId` de la requete HTTP jusque dans l'enveloppe Kafka.
- **Negatives / Trade-offs** :
  - Livraison **At-Least-Once** implique que tous les consumers (`tellico-catalog`, Spark Silver) doivent etre **idempotents** en utilisant le champ `eventId` (UUID) de l'enveloppe.
  - Legere latence de polling (configurable, ex. 2 secondes) entre le commit SQL et la publication Kafka.
