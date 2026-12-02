# Pipeline CI/CD — `u4-api-social`

> Flujo de integración continua y verificación local para `u4-api-social` alineado con `team.md` (§Way of Working y §Deployment), `.github/workflows/ci.yml` y la política de ausencia de despliegues remotos (`performance-design.md`, `security-design.md`, `scalability-design.md`, `reliability-design.md`, `observability-design.md`, `logical-components.md`, `components.md`, `functional-spec.md`, `contract-summary.md`).

## Principios operativos

- **Sin CD ni despliegue remoto**: no existen entornos `staging`, `preview` ni `production` remotos. "Desplegar" significa arrancar `melodify-postgres` en Docker local y el proceso Fastify en el portátil (`NFR9.1`).
- **Flujo de ramas y PRs (`team.md`)**: la unidad nace de `develop` (trabajo actual en `feat/backend-api`), entra exclusivamente por Pull Request con plantilla `.github/pull_request_template.md`, título y commits en **Conventional Commits** (`commitlint`), y se integra en `develop` mediante **squash merge**. `main` solo recibe entregas squash desde `develop`.

## Etapas del pipeline y puertas

| Etapa | Disparador | Comandos / Mecanismo | Puerta de aprobación |
|---|---|---|---|
| 1. Validación de mensajes de commit | Cada `push` / `pull_request` hacia `develop` o `main` | `commitlint` (`.commitlintrc.json`) sobre historial y título de PR en `.github/workflows/ci.yml` | Obligatoria (`exit 0`); bloquea PR si incumple formato convencional |
| 2. Análisis estático y compilación | Cada `push` / `pull_request` (`ubuntu-latest`, Node 22) y verificación local | `npm run typecheck` (`tsc -b`) + `npm run lint` (`eslint .`) + comprobación de cero `console.*` en `apps/api/src/**` | Obligatoria (`exit 0`) |
| 3. Pruebas móviles y contratos compartidos | Cada `push` / `pull_request` en `.github/workflows/ci.yml` y verificación local | `npm test` (Jest: `app` y `packages/*`, incluyendo `@melodify/contracts`) | Obligatoria (`100 %` suites en verde) |
| 4. Pruebas de integración del API y cobertura | Verificación local contra `melodify_test` (`TEST_DATABASE_URL`) y job de servicio PostgreSQL exigido por `team.md` en `.github/workflows/ci.yml` | `docker compose -f apps/api/docker-compose.yml up -d` -> `npx prisma migrate deploy` -> `npm --workspace @melodify/api exec vitest run --coverage` | Obligatoria (`exit 0` y cobertura >= `80 %` líneas/sentencias/funciones, `>= 70 %` ramas en `apps/api/src/**` sin `server.ts`) |
| 5. Verificación funcional entre dos dispositivos | Manual en red LAN local al cierre de entrega | Levantar `apps/api` (`0.0.0.0:3000`) + Postgres y probar perfil, edición, likes, comentarios, seguimientos y actividad entre dispositivo A y B | Criterio manual de cierre según `team.md` |

## Gestión de secretos y rollback

- **Secretos en local y CI**: `.env` vive solo localmente e ignorado por `.gitignore`; `apps/api/.env.example` documenta las claves sin secretos reales (`JWT_ACCESS_SECRET` de prueba en CI/test únicamente, nunca credenciales productivas ni secretos de Spotify).
- **Estrategia de rollback**:
  - Como `u4-api-social` **no modifica `apps/api/prisma/schema.prisma` ni migraciones SQL** (`NFR8.2`), cualquier reversión consiste en revertir el commit squash de la rama de integración sin migración destructiva de base de datos.
  - En ejecución local ante un fallo durante el desarrollo, `git revert` sobre el commit y reinicio del proceso Fastify restauran el estado anterior de `u3-api-skeleton` manteniendo intactos los datos en `melodify-pgdata`.
