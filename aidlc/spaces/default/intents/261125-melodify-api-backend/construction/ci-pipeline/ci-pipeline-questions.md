# CI Pipeline — Decisiones resueltas desde prácticas afirmadas

> Las cuatro preguntas de configuración CI ya estaban respondidas y afirmadas en `aidlc/spaces/default/memory/team.md` (§Way of Working, §Testing Posture, §Deployment), `aidlc/spaces/default/memory/project.md`, `.github/workflows/ci.yml` y los documentos `infrastructure-design/cicd-pipeline.md` de `u3-api-skeleton`, `u4-api-social` y `u5-app-adapter`.

1. **Herramienta de CI en uso**: GitHub Actions (`.github/workflows/ci.yml`, `.commitlintrc.json`). `[memory:team.md]`
2. **Estrategia de ramas**: dos ramas de larga vida — `develop` como rama de integración mediante PR con squash desde ramas de trabajo (`feat/backend-api` o ramas de Bolt) y `main` exclusivamente para entregas squash desde `develop`. `[memory:team.md]`
3. **Puertas de calidad obligatorias antes del merge**: `commitlint` (commits y título de PR en Conventional Commits), `npm run typecheck` (`tsc -b`), `npm run lint` (`eslint .`), `npm test` (`jest --coverage` >= 80 % de líneas en `app/src/**` y paquetes), y job `api-tests` con PostgreSQL 16 (`TEST_DATABASE_URL`, `prisma migrate deploy` y `npm --workspace @melodify/api exec -- vitest run --coverage` >= 80/80/80/70). `[memory:team.md]`
4. **Repositorios de artefactos**: Ninguno (`N/A`) — por regla permanente de despliegue (`team.md` §Deployment / `project.md` §Forbidden), no se construyen ni publican imágenes ECR, paquetes CodeArtifact/S3 ni binarios EAS/App Store/Google Play; toda ejecución real ocurre en el portátil + Expo Go en red Wi-Fi local. `[memory:team.md]`
