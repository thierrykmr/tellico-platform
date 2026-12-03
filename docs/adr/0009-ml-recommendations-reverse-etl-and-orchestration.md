# ADR-0009 : Recommandations ML locales (Similarite Cosinus), Reverse ETL et Orchestration Medaillon

- **Statut** : Accepted
- **Date** : 2026-12-03
- **Phase** : Phase 5 — Boucle Analytique -> Operationnelle (IA & Orchestration)

## Contexte
Jusqu'a la Phase 4, le flux de donnees etait unidirectionnel :
`tellico-core / tellico-catalog` (OLTP) -> `Kafka` -> `Spark + Delta Lake` (OLAP).

Or, la vision produit du `README.md` de Tellicoo est d'utiliser l'IA pour ameliorer l'experience utilisateur et les ventes. Il faut donc **boucler la boucle** : calculer des recommandations produits pertinentes a partir des donnees Gold du Lakehouse et les servir a tres faible latence (< 10 ms) dans `tellico-catalog` via GraphQL, sans dependance couteuse a un LLM externe.

## Decision
1. **Algorithme de recommandation deterministe et local (Similarite Cosinus Item-to-Item)** (`tellico-data/src/tellico_data/ml/recommender.py`) :
   - A partir des paniers commandes (couche Silver/Gold), on calcule la similarite cosinus entre paires de produits :
     `score(A, B) = co_purchases(A, B) / sqrt(orders(A) * orders(B))`.
   - Cette normalisation evite le biais classique des simples co-occurrences (qui recommanderaient toujours le produit le plus vendu du site a tout le monde).
2. **Reverse ETL vers `tellico-catalog`** (`tellico-data/src/tellico_data/jobs/reverse_etl_recommendations.py`) :
   - Les top-K `recommendedProductIds` calcules en batch sont pousses vers `tellico-catalog` via la mutation GraphQL `updateProductRecommendations(id, recommendedProductIds)`.
   - `tellico-catalog` les stocke directement dans le document MongoDB du produit et expose la query `recommendedProducts(id)` en lecture ultra-rapide (< 10 ms).
3. **Orchestration Medaillon avec Data Quality Gate** (`tellico-data/src/tellico_data/orchestration/medallion_pipeline.py`) :
   - Orchestrateur DAG modulaire executant les etapes dans l'ordre (`bronze_ingest` -> `silver_orders` -> `silver_users_gdpr` -> `gold_analytics` -> `data_quality_gate` -> `reverse_etl_recommendations`).
   - Chaque etape est une tache Python autonome (facilement enregistrable comme `@asset` Dagster ou `PythonOperator` Airflow), avec mesure de duree, logging structure et arret immediat (*fail-fast*) si la porte de qualite echoue (ex. taux de quarantaine trop eleve).

## Alternatives ecartees
- **Appel synchrone a un LLM (Gemini / OpenAI) sur chaque fiche produit** : latence elevee (500 ms - 2 s), cout variable par requete, risque d'hallucination d'IDs produits. Un LLM reste pertinent en complement pour la recherche conversationnelle ou la generation de descriptions, pas pour le filtrage collaboratif.
- **Deployer un cluster Apache Airflow complet (Webserver + Scheduler + Postgres + Redis) en local** : +2 Go de RAM supplementaires pour orchestrer 5 taches ; un orchestrateur DAG Python propre et testable permet d'apprendre les concepts (dependances, quality gates, idempotence) tout en restant immediatement portable vers Dagster/Airflow.

## Consequences
- **Positives** :
  - Boucle Data -> Produit complete (OLTP -> Streaming -> Lakehouse Medaillon -> ML -> Reverse ETL -> GraphQL Serving).
  - Cout d'inference nul (0 EUR), deterministe, reproductible et couvert par tests unitaires.
- **Negatives / Trade-offs** :
  - Les recommandations sont mises a jour en batch (latence = frequence d'execution du DAG) plutot qu'en temps reel strict.
  - Probleme classique du *Cold Start* pour un produit tout juste cree sans historique de commande (mitigable par fallback sur les produits populaires de la meme categorie).
