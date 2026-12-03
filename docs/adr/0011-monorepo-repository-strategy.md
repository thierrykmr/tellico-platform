# ADR-0011 : Consolidation en Monorepo (`tellico-platform`) avec CI filtree par chemin

- **Statut** : Accepted
- **Date** : 2026-12-03
- **Phase** : Gouvernance & Organisation du code

## Contexte
Au fil des Phases 1 a 5, la plateforme Tellicoo s'est structuree en 5 briques fortement coherentes :
- `tellico-back/` (`tellico-core`, NestJS REST + MySQL)
- `tellico-catalog/` (NestJS GraphQL + MongoDB + S3)
- `tellico-data/` (Apache Spark + Delta Lake + ML + Reverse ETL)
- `tellico-contracts/` (Data Contracts ODCS + JSON Schemas)
- `docs/adr/` (Architecture Decision Records)

Gerer 3 a 4 depots Git separes (Polyrepo) pour une equipe reduite cree une friction inutile lors des evolutions cross-services (ex. modifier un Data Contract, son producteur et son consommateur Spark) et fragmente la lisibilite du projet.

## Decision
Nous consolidons l'ensemble dans un **Monorepo unique** a la racine `Tellicoo/` :
1. **Un seul depot Git** regroupant services, Data Platform, Data Contracts et ADRs.
2. **CI/CD isolee par composant** via `.github/workflows/ci-core.yml`, `ci-catalog.yml` et `ci-data.yml` utilisant les filtres `on.push.paths` / `on.pull_request.paths` afin de ne lancer les builds et tests que des composants modifies.
3. **Protection stricte des secrets** via un `.gitignore` racine bloquant `**/.env` et `**/.env.*` (tout en conservant `!**/.env.example`).

## Alternatives ecartees
- **Conserver 4 repos separes (Polyrepo)** : pertinent pour une organisation de 50+ developpeurs avec equipes autonomes et permissions distinctes, mais surdimensionne ici.
- **Git Submodules** : notoirement fragiles sur les mises a jour de pointeurs et la CI.

## Consequences
- **Positives** :
  - Un seul `git clone` pour disposer de toute la plateforme, des contrats et des 11 ADRs.
  - Changements atomiques cross-services (Data Contract + Producteur + Consommateur dans une meme PR).
- **Negatives / Trade-offs** :
  - Necessite de maintenir des filtres `paths:` propres dans GitHub Actions pour garder une CI rapide.
