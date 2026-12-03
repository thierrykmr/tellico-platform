# tellico-contracts

Socle centralise des **Data Contracts** et **JSON Schemas** du projet Tellicoo (inspire de l'Open Data Contract Standard - ODCS).

## Principes directeurs
- **Shift-Left Data Quality** : tout evenement emis par `tellico-core` ou `tellico-catalog` doit respecter son schema versionne avant publication.
- **Compatibilite BACKWARD** : ajouter un champ optionnel est autorise dans une version mineure ; supprimer, renommer ou changer le type d'un champ requiert une nouvelle version majeure (`v1` -> `v2`).
- **Gouvernance PII (RGPD)** : chaque propriete sensible est explicitement annotee `pii: true` dans le contrat YAML afin que `tellico-data` (Spark Silver) puisse pseudonymiser automatiquement les colonnes concernees.
- **Montants financiers** : exprimes en **centimes entiers** (`integer`) avec devise ISO 4217 (`currency`) pour eviter les erreurs d'arrondi flottant.

## Structure
- `schemas/` : JSON Schemas (Draft 2020-12) utilisables par les producteurs/consommateurs (NestJS, Schema Registry, Spark).
- `contracts/` : fiches de gouvernance ODCS (proprietaire, SLA, regles qualite, classification PII, politique de retention).
