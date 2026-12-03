# ADR-0004 : Durcissement securite API (OWASP), configuration et Docker multi-stage

- **Statut** : Accepted
- **Date** : 2026-12-02
- **Phase** : Phase 1 — Securite & DevOps

## Contexte
L'audit initial a mis en evidence plusieurs failles classiques (OWASP API Security Top 10) :
- **BOPLA / Exposition de donnees sensibles** : `UserEntity` renvoyait `password` et `refreshToken` dans les reponses JSON.
- **BOLA / IDOR et Broken Function Level Authorization** : routes `UserController` sans verification de proprietaire/role, `AdminCartController` avec `RoleGuard` commente, route `POST /users` creant un compte sans hashage.
- **Mass Assignment** : `ValidationPipe` sans `whitelist: true` ni `forbidNonWhitelisted: true`.
- **Configuration & Docker** : `if (process.env.PROD)` evaluant la chaine `"false"` a `true`, identifiants MySQL en dur dans `docker-compose.yml`, image Docker lourde `node:22` executant le process en `root`.

## Decision
1. **Serialisation & Validation strictes** (`src/main.ts`, `src/module/user/entities/user.entity.ts`) :
   - `@Exclude()` sur `password` et `refreshToken` + `ClassSerializerInterceptor` global.
   - `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })`.
   - Suppression de `refreshToken` dans `CreateUserDto` et creation d'une methode interne `UserService.updateRefreshToken`.
2. **Controle d'acces (RBAC + Ownership)** :
   - `RoleGuard` securise contre `req.user === undefined`.
   - `UserController` protege par `AccessTokenGuard`, `RoleGuard` (`ADMIN` sur `findAll`) et verification `assertOwnerOrAdmin`.
   - `AdminCartController` protege par `@UseGuards(AccessTokenGuard, RoleGuard)` et `@Roles(UserRole.ADMIN)`.
3. **Defense en profondeur HTTP** :
   - `helmet()` pour les en-tetes de securite, CORS explicite, `ThrottlerModule` (100 req/min par defaut), `ConfigModule.forRoot({ isGlobal: true })`.
   - Remplacement des `console.log`/`console.error` par `Logger` NestJS.
4. **Docker & CI** :
   - `Dockerfile` multi-stage sur `node:22-alpine` avec cible `development` et cible `production` executant le process sous `USER node` (non-root) + `.dockerignore`.
   - Healthcheck MySQL dans `docker-compose.yml` utilisant `$$MYSQL_USER` / `$$MYSQL_PASSWORD` au lieu de secrets en dur.
   - Workflow GitHub Actions (`.github/workflows/ci.yml`) executant `npm ci`, `npm run build` et `npm test -- --runInBand`.

## Alternatives ecartees
- **Filtrage manuel des champs dans chaque controleur** : source d'oubli et de regressions. `@Exclude()` + `ClassSerializerInterceptor` garantit la protection par defaut.
- **Garder une seule image Docker dev/prod** : embarque les `devDependencies`, le code source TypeScript et tourne en `root`, augmentant fortement la surface d'attaque.

## Consequences
- **Positives** :
  - Surface d'attaque reduite des le socle initial.
  - Configuration deterministe (`PROD === 'true'`, `DB_SYNCHRONIZE === 'true'`), aucun secret en dur dans Git.
- **Negatives / Trade-offs** :
  - `forbidNonWhitelisted: true` rejette (HTTP 400) toute requete envoyant des proprietes inconnues ; les clients front-end doivent respecter strictement les DTOs documentes dans Swagger (`/api/docs`).
