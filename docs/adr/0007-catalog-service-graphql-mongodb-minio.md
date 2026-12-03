# ADR-0007 : Service `tellico-catalog` (NestJS GraphQL Code-First + MongoDB + MinIO)

- **Statut** : Accepted
- **Date** : 2026-12-03
- **Phase** : Phase 3B — Extraction du 2e service (Polyglot Persistence)

## Contexte
Dans l'[ADR-0001](./0001-two-services-polyglot-architecture.md), nous avons acte la separation entre le plan transactionnel (`tellico-core`, MySQL/REST) et le catalogue produits (`tellico-catalog`, MongoDB/GraphQL).

Le catalogue presente trois exigences specifiques :
1. **Attributs polymorphes** : chaque categorie de produit possede des caracteristiques differentes (`RAM/stockage`, `taille/couleur`, `ISBN/auteur`).
2. **Requetes flexibles cote client** : la page liste, la fiche produit detaillee et le mobile n'ont pas besoin des memes champs.
3. **Decouplage complet avec `tellico-core`** : aucune dependance synchrone bloquante entre les deux bases.

## Decision
1. **Service autonome `tellico-catalog/`** (NestJS 11, TypeScript) avec son propre cycle de vie, ses tests, son `Dockerfile` multi-stage non-root et sa CI.
2. **MongoDB (`@nestjs/mongoose`)** :
   - Collection `products` avec champ libre `attributes` (JSON/Mixed), sous-documents `images` (URLs MinIO bucket `product-assets`), champ `recommendedProductIds` (pret pour les recommandations Spark MLlib Gold) et index texte sur `title`, `description`, `category`, `tags`.
   - Prix stockes en **centimes entiers (`priceCents`)** + devise ISO 4217 (`currency`), alignes sur `tellico-contracts/schemas/catalog.product.upserted.v1.schema.json`.
3. **GraphQL Code-First (`@nestjs/graphql` + `@nestjs/apollo`)** :
   - Schema GraphQL genere automatiquement depuis les classes TypeScript (`@ObjectType`, `@InputType`, `@Resolver`), evitant la duplication de types.
   - Queries : `products`, `product`, `searchProducts`.
   - Mutations : `createProduct`, `updateProduct`, `deactivateProduct`.
4. **Synchronisation asynchrone Kafka** :
   - Toute mutation catalogue publie `catalog.product.upserted` (enveloppe `TellicoEventEnvelopeV1`) sur `tellico.catalog.v1`.
   - Un consumer idempotent ecoute `tellico.inventory.v1` (`inventory.stock.updated`) pour mettre a jour le flag `inStock` dans MongoDB.
5. **Stockage objet MinIO (S3-compatible)** :
   - Bucket `product-assets` dedie aux images produits (et reutilise en Phase 4 avec un bucket `tellico-lakehouse` pour Spark + Delta Lake).

## Alternatives ecartees
- **GraphQL Schema-First (fichiers `.graphql` maintenus a la main)** : double maintenance entre SDL et types TypeScript. Le mode Code-First avec NestJS garantit une seule source de verite.
- **Partager la base MySQL de `tellico-core`** : anti-pattern majeur (*Shared Database*) qui recree un couplage fort entre services.

## Consequences
- **Positives** :
  - Requetes front-end optimisees (zero over-fetching) et schema produit extensible sans migration SQL a chaque nouvelle categorie.
  - Veritable polyglot persistence (MySQL + MongoDB + MinIO) et donnees multi-sources pour le Lakehouse Phase 4.
- **Negatives / Trade-offs** :
  - Gestion de la coherence eventuelle sur `inStock` (acceptee car `tellico-core` verifie le stock de maniere atomique au checkout).
