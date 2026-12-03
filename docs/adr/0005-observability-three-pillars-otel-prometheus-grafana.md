# ADR-0005 : Observabilite 3 piliers (OpenTelemetry, Prometheus, Loki, Tempo, Grafana)

- **Statut** : Accepted
- **Date** : 2026-12-02
- **Phase** : Phase 2 — Observabilite & Monitoring

## Contexte
Un systeme backend (a fortiori lorsqu'il evolue vers 2 services + Kafka + Spark) ne peut pas etre exploite de maniere fiable avec de simples `console.log`. En cas de lenteur ou d'erreur en production, un ingenieur doit pouvoir repondre en quelques secondes a trois questions :
1. **Est-ce que le systeme est en sante et quel est l'impact global ?** (Metriques — Golden Signals / RED : Rate, Errors, Duration).
2. **Ou exactement le temps a-t-il ete passe dans la requete ?** (Traces distribuees : API -> MySQL -> Kafka -> Catalog).
3. **Quel est le contexte exact de l'erreur ?** (Logs JSON structures correles au `trace_id`).

## Decision
Nous implementons les **3 piliers de l'observabilite** autour de standards ouverts (vendor-agnostic) :
1. **Sondes de sante Kubernetes-ready (`@nestjs/terminus`)** :
   - `GET /health/live` (liveness probe : le process Node.js repond).
   - `GET /health/ready` (readiness probe : MySQL est joignable et pret).
2. **Metriques Prometheus (`prom-client`)** :
   - Endpoint `GET /metrics` au format texte Prometheus.
   - Metriques systeme Node.js (CPU, event loop lag, heap/GC) + metriques HTTP RED (`tellico_http_requests_total`, `tellico_http_request_duration_seconds`) via un intercepteur global + compteurs metier (`tellico_orders_placed_total`, `tellico_payments_processed_total`).
3. **Traces distribuees OpenTelemetry (`@opentelemetry/sdk-node`)** :
   - Auto-instrumentation HTTP/Express/MySQL initialisee avant le bootstrap NestJS (`src/observability/telemetry.ts`), exportee en OTLP HTTP vers l'**OpenTelemetry Collector**.
   - Desactivee par defaut si `OTEL_ENABLED !== 'true'` afin de ne jamais ralentir ou bloquer les tests unitaires.
4. **Logs structures JSON (`nestjs-pino`)** :
   - Logs JSON performants, redaction automatique des champs sensibles (`authorization`, `cookie`, `password`, `refreshToken`) et injection automatique des champs `trace_id` et `span_id` depuis le contexte OpenTelemetry actif.
5. **Stack locale modulaire via profil Docker Compose (`--profile observability`)** :
   - **OpenTelemetry Collector** -> route les traces vers **Grafana Tempo**.
   - **Prometheus** -> scrape `tellico-back:3009/metrics`.
   - **Grafana Loki** -> stocke les logs structures.
   - **Grafana** -> datasources Prometheus, Tempo et Loki pre-provisionnees + dashboard Tellicoo Golden Signals.

## Alternatives ecartees
- **Solution SaaS proprietaire (Datadog / New Relic)** : excellente en entreprise, mais ne permet pas de comprendre l'architecture interne d'une stack d'observabilite ni de tourner 100% en local gratuitement.
- **Stack ELK (Elasticsearch + Logstash + Kibana)** : tres gourmande en RAM en local par rapport a Grafana Loki + Tempo + Prometheus.

## Consequences
- **Positives** :
  - Correlation native Logs <-> Traces <-> Metriques dans Grafana (cliquer sur un pic de latence Prometheus -> ouvrir la trace Tempo -> lire les logs Pino associes).
  - Architecture portable : basculer vers un backend cloud (GCP Cloud Trace, AWS X-Ray, Grafana Cloud) ne demande qu'une ligne de config dans `otel-collector-config.yaml`, sans toucher au code applicatif.
- **Negatives / Trade-offs** :
  - Leger surcout memoire/CPU lors de l'activation du profil Docker `observability` (mitige par l'usage de `profiles: ["observability"]` dans `docker-compose.yml`).
  - L'endpoint `/metrics` devra etre restreint au reseau interne (ou reverse proxy) en production.
