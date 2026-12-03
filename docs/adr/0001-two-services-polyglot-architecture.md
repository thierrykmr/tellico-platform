# ADR-0001 : Architecture a 2 services (Polyglot Persistence) et module Paiement decouple

- **Statut** : Accepted
- **Date** : 2026-12-02
- **Phase** : Phase 1 — Fondation & Architecture cible

## Contexte
Tellicoo est une plateforme e-commerce orientee IA qui doit :
1. Garantir une forte integrite transactionnelle (utilisateurs, paniers, stocks, commandes, paiements, factures).
2. Gerer un catalogue produit polymorphe (attributs variables selon la categorie) a tres fort ratio lecture/ecriture.
3. Permettre une montee en competence concrete sur les patterns distribues (Kafka, traces distribuees OpenTelemetry, Lakehouse multi-sources Spark + Delta Lake) sans sombrer dans la complexite operationnelle d'une architecture a 10 microservices.

## Decision
Nous adoptons une architecture a **2 services applicatifs** + **1 plateforme Data** :
1. **`tellico-core` (NestJS REST + MySQL 8)** : gere `auth`, `users`, `cart`, `orders`, `inventory`, `payment` (module interne decouple), `invoice`, `complaint`, `supportRequest`, `history`.
2. **`tellico-catalog` (NestJS GraphQL + MongoDB + MinIO)** : gere le catalogue produits, variantes, attributs dynamiques, images et recommandations IA.
3. **Synchronisation asynchrone via Kafka (Event-Carried State Transfer)** :
   - Aucun appel HTTP/GraphQL synchrone entre `core` et `catalog` au checkout.
   - `catalog` publie `catalog.product.upserted.v1` -> `core` maintient une projection locale legere (`product_snapshots` / `inventory`).
   - `core` publie `inventory.stock.updated.v1` -> `catalog` met a jour son indicateur `inStock`.

## Alternatives ecartees
- **Monolithe pur (1 service MySQL)** : plus simple au depart, mais ne permet pas de pratiquer la polyglot persistence, GraphQL sur catalogue, ni les vraies traces distribuees inter-services.
- **3 services en extrayant `payment-service` immediatement** : necessite un Saga Pattern distribue (reservation stock -> paiement -> compensation en cas d'echec/timeout) et un 3e cycle de vie CI/CD. Trop couteux a ce stade ; nous isolons donc `payment` en module interne decouple (pret a etre extrait en v2 si besoin).

## Consequences
- **Positives** :
  - Chaque base de donnees est utilisee pour ce qu'elle fait le mieux (MySQL ACID vs MongoDB document).
  - REST reste utilise la ou il excelle (auth cookies `httpOnly`, webhooks, uploads) et GraphQL sur la lecture flexible du catalogue.
  - Le Lakehouse Spark/Delta Lake ingere de vraies sources heterogenes (SQL + NoSQL + Kafka).
- **Negatives / Trade-offs** :
  - Coherence eventuelle entre `catalog` et `core` (un produit qui vient de passer en rupture peut rester affiche "en stock" quelques centaines de millisecondes sur le catalogue, mais la transaction ACID dans `core` bloque tout sur-vendu).
  - Necessite de gerer l'authentification stateless entre services (JWT signe, idealement RS256).
