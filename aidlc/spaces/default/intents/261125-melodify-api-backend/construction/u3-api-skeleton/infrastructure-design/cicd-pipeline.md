# Pipeline CI/CD — u3-api-skeleton

> Proveniencia: `infrastructure-specification.md`, `monitoring-design.md`, `security-design.md`, `reliability-design.md` (`NFR8.4`, `NFR9.3`), `logical-components.md`, `components.md`, `functional-spec.md`, `contract-summary.md` y las prácticas afirmadas en `team.md` (§Way of Working, §Testing Posture, §Deployment) y `project.md` (§Mandated, §Forbidden). Por regla permanente del equipo, el pipeline **solo valida**: nunca construye artefactos de tienda, no firma binarios ni despliega a entornos remotos.

## Estrategia de ramas y promoción entre entornos

El repositorio usa dos ramas de larga vida (`team.md` §Way of Working):

1. **Trabajo de Bolt / unidad (`feat/<tema>` o rama de Bolt desde `develop`)**: todo desarrollo nace de `develop` y se integra de vuelta en `develop` mediante Pull Request con **squash merge** nombrado con el slug del Bolt y siguiendo Conventional Commits.
2. **Integración (`develop`)**: representa el estado validado más reciente del monorepo (`app`, `apps/api`, `packages/*`).
3. **Entregas (`main`)**: recibe exclusivamente **squash merges desde `develop`** vía PR cuando una entrega completa supera el CI y la verificación manual en los dos dispositivos en red local.
4. **Entorno de ejecución local**: no hay promoción a staging ni a producción remota (`NFR9.3`). «Desplegar» consiste en levantar PostgreSQL (`docker compose up -d` en `apps/api`) y arrancar el servicio Fastify en el portátil (`npm --workspace @melodify/api run dev`).

## Etapas del pipeline de CI (`.github/workflows/ci.yml`)

Disparadores: `push` y `pull_request` sobre `main` y `develop`. Permisos mínimos de token: `contents: read`, `pull-requests: read` (principio de mínimo privilegio).

| Job / Etapa | Qué ejecuta | Servicio / Base | Puerta de bloqueo |
|---|---|---|---|
| `commit-lint` | `wagoid/commitlint-github-action@v6` con `.commitlintrc.json` sobre los commits del push/PR y `commitlint` sobre `PR_TITLE`. | Ninguno | Obligatorio: todo commit y título de PR debe cumplir Conventional Commits. |
| `code-quality` — TypeScript | `npm run typecheck` (`tsc -b` cubriendo `app`, `apps/api` y `packages/contracts`). | Ninguno | Obligatorio: `strict: true` sin errores ni `any` sin justificar. |
| `code-quality` — Linter | `npm run lint` (`eslint .` con reglas de frontera entre paquetes). | Ninguno | Obligatorio: 0 errores ESLint. |
| `code-quality` — App móvil | `npm test` (`jest --coverage` con `jest-expo`). | Ninguno (dobles de Spotify, sin red) | Obligatorio: suite verde y >= 80 % de líneas en `app/src/**`. |
| `api-tests` — Servicio `apps/api` *(a completar en etapa `ci-pipeline` 3.7)* | `npx prisma migrate deploy` + `npm --workspace @melodify/api exec vitest run --coverage` en serie (`fileParallelism: false`). | Servicio GitHub Actions `postgres:16-alpine` con healthcheck `pg_isready` y base `melodify_test`. | Obligatorio (`team.md` §Way of Working): suite verde con Argon2id real y PostgreSQL real + umbrales v8 >= **80 %** líneas, sentencias y funciones y >= **70 %** ramas en `apps/api/src/**` (excluyendo `server.ts`). |

**Brecha actual anotada**: `.github/workflows/ci.yml` ya ejecuta `commit-lint`, `typecheck`, `lint` y `npm test` (Jest), pero todavía no incluye el job `api-tests` con el servicio `postgres:16-alpine` y `TEST_DATABASE_URL` exigido por `team.md` §Way of Working. Su incorporación en `.github/workflows/ci.yml` queda asignada a la etapa `ci-pipeline` (3.7), manteniendo desde U3 el comando de verificación de Construction (`npm run typecheck && npm run lint && npm test && npm --workspace @melodify/api exec vitest run --coverage`).

```mermaid
flowchart LR
    pr["Push / PR a develop o main"] --> commit["commit-lint (Conventional Commits)"]
    pr --> qual["code-quality: npm ci -> typecheck -> lint -> Jest"]
    pr --> api["api-tests: Postgres 16 -> prisma migrate deploy -> Vitest + v8 (80/80/80/70)"]
    commit --> gate{"Todas las puertas en verde"}
    qual --> gate
    api --> gate
    gate -->|sí + revisión PR| merge["Squash merge a develop (o main)"]
    gate -->|no| block["Merge bloqueado"]
```

Text fallback: cada push o PR hacia `develop` o `main` dispara en paralelo `commit-lint`, `code-quality` (`typecheck`, `lint` y Jest) y el job `api-tests` con PostgreSQL 16 de servicio ejecutando migraciones y Vitest con cobertura v8 (80 % líneas/sentencias/funciones y 70 % ramas); solo cuando todas las puertas pasan en verde y el PR es aprobado se autoriza el squash merge, sin pasos de build ni despliegue remoto.

## Gestión de secretos y configuración en CI/CD

- **Sin credenciales reales en el repositorio**: `.env` y `apps/api/.env` permanecen ignorados en `.gitignore`; solo `.env.example` vive versionado (`NFR1.3`, `project.md` §Forbidden).
- **Secretos efímeros en CI**: el job de pruebas del API define `TEST_DATABASE_URL` apuntando al contenedor efímero `postgres:16-alpine` del runner y un `JWT_ACCESS_SECRET` de prueba (>= 32 caracteres) exclusivo del job, sin acceso a secretos externos ni credenciales de Spotify (`NFR1.8`).
- **Sin caché de credenciales ni publicación de paquetes**: no se publican imágenes Docker ni paquetes npm a registros externos.

## Procedimiento de rollback (código y esquema)

Conforme a `team.md` §Way of Working y §Deployment:

1. **Rollback de código en U3**: ejecutar `git revert <sha-squash-del-bolt>` sobre `develop` (y sobre `main` vía PR si la entrega ya viajó a `main`) y reiniciar el proceso local de `apps/api` en el portátil.
2. **Rollback de esquema**: U3 **no añade migraciones ni modifica `apps/api/prisma/schema.prisma`** (`NFR6.6`, `NFR8.2`), por lo que cualquier rollback de U3 es puramente de código. Si un cambio futuro tocara el esquema de U1, exige obligatoriamente una migración de reversión revisada y la autorización explícita de quien aprueba el PR (`project.md` §Forbidden).
3. **Verificación tras rollback**: reejecutar `npm run typecheck && npm run lint && npm test && npm --workspace @melodify/api exec vitest run --coverage` y comprobar `GET /api/v1/health` -> `200 OK`.
