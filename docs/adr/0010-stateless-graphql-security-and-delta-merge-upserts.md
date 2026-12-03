# ADR-0010 : Securite stateless GraphQL (`tellico-catalog`) et Upserts ACID Delta Lake (`MERGE INTO`)

- **Statut** : Accepted
- **Date** : 2026-12-03
- **Phase** : Durcissement Production-Ready

## Contexte
Deux ecarts de niveau production ont ete identifies lors de l'audit post-Phase 5 :
1. Les mutations GraphQL de `tellico-catalog` (`createProduct`, `updateProduct`, `deactivateProduct`, `updateProductRecommendations`) n'avaient pas encore de controle d'authentification ni d'autorisation.
2. Le job Silver `silver_orders_transform.py` utilisait `mode("overwrite")`, ce qui reecrit integralement la table Delta a chaque execution (non scalable a volume).

## Decision
1. **Securite stateless dans `tellico-catalog`** (`src/auth/`):
   - **`GqlJwtRolesGuard`** : extrait le Bearer JWT du contexte GraphQL (`GqlExecutionContext`), verifie la signature localement (stateless, sans appel reseau a `tellico-core`) et controle le role (`SELLER` ou `ADMIN`) sur les mutations produit.
   - **`InternalApiKeyGuard`** : protege la mutation machine-a-machine `updateProductRecommendations` via l'en-tete `x-internal-api-key` (comparaison a temps constant `crypto.timingSafeEqual`) utilise par le job Reverse ETL `tellico-data`.
   - Les queries publiques de lecture catalogue (`products`, `product`, `searchProducts`, `recommendedProducts`) restent ouvertes aux visiteurs.
2. **Upserts incrementaux ACID dans Delta Lake (`MERGE INTO`)** (`tellico-data/src/tellico_data/jobs/silver_orders_transform.py`) :
   - Si la table Delta `silver/orders` existe deja (`DeltaTable.isDeltaTable`), on execute un `MERGE INTO` sur `target.event_id = source.event_id` (`whenNotMatchedInsertAll()`).
   - Cela garantit l'idempotence en ecriture, evite la reecriture complete et preserve l'historique **Time Travel** de Delta Lake.

## Consequences
- **Positives** :
  - Elimination de la faille critique d'acces anonyme aux mutations GraphQL.
  - Pipeline Silver reellement incremental et idempotent sur Delta Lake.
- **Negatives / Trade-offs** :
  - Le secret JWT (`JWT_ACCESS_SECRET`) et la cle interne (`CATALOG_INTERNAL_API_KEY`) doivent etre synchronises entre `tellico-core`, `tellico-catalog` et `tellico-data` (idealement via un Secret Manager en production, et migration future vers RS256 asymetrique pour ne partager que la cle publique).
