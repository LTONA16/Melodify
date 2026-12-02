# Configuración de CI Pipeline — `261125-melodify-api-backend`

## Sources

- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u1-schema-base/code-generation/code-summary.md`
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u2-contracts/code-generation/code-summary.md`
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u3-api-skeleton/code-generation/code-summary.md`
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u4-api-social/code-generation/code-summary.md`
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u5-app-adapter/code-generation/code-summary.md`
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/build-and-test/build-and-test-summary.md`
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/build-and-test/test-results.md`
- `aidlc/spaces/default/memory/team.md`

## 1. Workflow implementado (`.github/workflows/ci.yml`)

El flujo de GitHub Actions se ejecuta en todo `push` y `pull_request` hacia `develop` y `main`, con permisos mínimos (`contents: read`, `pull-requests: read`), Node.js `22` y caché npm sobre `package-lock.json`:

| Job | Runner / Servicio | Pasos ejecutados | Alcance |
|---|---|---|---|
| `commit-lint` | `ubuntu-latest` | `actions/checkout@v4` (`fetch-depth: 0`) + `wagoid/commitlint-github-action@v6` con `.commitlintrc.json` | Todos los commits del push/PR en formato Conventional Commits |
| `code-quality` | `ubuntu-latest`, Node `22` | `npm ci` -> `npm run -w @melodify/api db:generate` -> `npm run typecheck` -> `npm run lint` -> `npm test` -> `commitlint` sobre `PR_TITLE` (en PR) | Compilación estricta (`packages/contracts`, `apps/api`, `packages/*`, `app`), ESLint con fronteras de paquete y suite Jest completa con cobertura |
| `api-tests` *(nuevo en esta etapa)* | `ubuntu-latest`, Node `22` + servicio `postgres:16-alpine` (`melodify_test`, healthcheck `pg_isready`) | `npm ci` -> `npm run -w @melodify/api db:generate` -> `npm --workspace @melodify/api run db:deploy` -> `npm --workspace @melodify/api exec -- vitest run --coverage` con `TEST_DATABASE_URL` | Migraciones Prisma desde cero, 15 archivos y 146 pruebas reales con Argon2id y cobertura v8 (`80/80/80/70`) |

## 2. Estrategia de ramas y Pull Requests

- **Integración (`develop`)**: las ramas de trabajo (`feat/backend-api` o ramas de Bolt nacidas desde `develop`) abren PR usando `.github/pull_request_template.md` e integran por **squash merge** una vez todas las puertas anteriores están en verde.
- **Entrega (`main`)**: recibe exclusivamente **squash merges desde `develop`** cuando el ciclo CI + verificación manual en dos dispositivos Expo Go sobre red Wi-Fi local queda completo.
- **Ausencia de repositorios de artefactos y despliegue remoto**: sin ECR, S3, CodeArtifact, EAS Build ni túneles (`team.md` §Deployment). La ejecución en red local usa `apps/api/docker-compose.yml` (`melodify-postgres`) y `npm --workspace @melodify/api run dev`.

## 3. Política de secretos en CI

- No se versionan `.env` ni secretos reales.
- `api-tests` utiliza únicamente credenciales efímeras descartables del contenedor de servicio `postgres:16-alpine` en GitHub Actions (`melodify:melodify@localhost:5432/melodify_test`) y no toca credenciales de Spotify.
