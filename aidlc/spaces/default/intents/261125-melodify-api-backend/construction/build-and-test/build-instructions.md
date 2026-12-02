# Instrucciones de compilación y ejecución — `261125-melodify-api-backend`

## Sources

- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u1-schema-base/code-generation/code-generation-plan.md`
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u1-schema-base/code-generation/unit-test-instructions.md`
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u1-schema-base/code-generation/code-summary.md`
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u2-contracts/code-generation/code-generation-plan.md`
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u2-contracts/code-generation/unit-test-instructions.md`
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u2-contracts/code-generation/code-summary.md`
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u3-api-skeleton/code-generation/code-generation-plan.md`
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u3-api-skeleton/code-generation/unit-test-instructions.md`
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u3-api-skeleton/code-generation/code-summary.md`
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u4-api-social/code-generation/code-generation-plan.md`
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u4-api-social/code-generation/unit-test-instructions.md`
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u4-api-social/code-generation/code-summary.md`
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u5-app-adapter/code-generation/code-generation-plan.md`
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u5-app-adapter/code-generation/unit-test-instructions.md`
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u5-app-adapter/code-generation/code-summary.md`

## 1. Instalación de dependencias

El repositorio es un monorepo npm con lockfile único en la raíz (`package-lock.json`) y espacios de trabajo `app`, `apps/*` y `packages/*` bajo Node.js 22:

```bash
npm ci
```

Si se regenera el cliente de Prisma tras cambios de esquema o instalación limpia:

```bash
npm run -w @melodify/api db:generate
```

## 2. Configuración de entorno y servicios locales

No existen entornos remotos, staging ni túneles; toda ejecución ocurre en el portátil del desarrollador (y en CI efímero para pruebas automáticas).

1. **Levantar PostgreSQL 16 local**:
   ```bash
   docker compose -f apps/api/docker-compose.yml up -d
   ```
   Crea el contenedor `melodify-postgres` en `127.0.0.1:55432` con dos bases: `melodify` (desarrollo) y `melodify_test` (pruebas, inicializada por `apps/api/docker/init-test-db.sql`).
2. **Variables de entorno locales** (nunca commitear `.env`):
   - Servicio (`apps/api/.env` a partir de `apps/api/.env.example`): `DATABASE_URL`, `TEST_DATABASE_URL`, `JWT_ACCESS_SECRET` (>= 32 caracteres), `ACCESS_TOKEN_TTL=15m`, `REFRESH_TOKEN_TTL_DAYS=30`, `CONSENT_NOTICE_VERSION=2026-11-v1`, `HOST=0.0.0.0`, `PORT=3000`, `CORS_ORIGINS=""`, `LOG_LEVEL=debug`.
   - App móvil (`app/.env` a partir de `app/.env.example`): `EXPO_PUBLIC_SPOTIFY_CLIENT_ID` (PKCE, sin client secret) y `EXPO_PUBLIC_API_URL=http://<IP-LAN-portátil>:3000`.
3. **Aplicar migraciones**:
   ```bash
   npm --workspace @melodify/api run db:deploy
   ```
   En pruebas, `apps/api/test/helpers/global-setup.ts` aplica `prisma migrate deploy` automáticamente sobre `TEST_DATABASE_URL`.

## 3. Comandos de compilación y verificación estática

El workspace no requiere empaquetado `dist` previo para pruebas: Metro/Babel compilan los paquetes internos desde `src` (`jest.config.js`), y `apps/api` corre sobre TypeScript/tsx en Node 22.

- **Verificación de tipos completa del monorepo (`packages/contracts`, `apps/api`, `packages/*`, `app`)**:
  ```bash
  npm run typecheck
  ```
- **Verificación de tipos aislada de contratos (`u2-contracts`)**:
  ```bash
  npx tsc -b packages/contracts
  ```
- **Reglas estáticas y fronteras de importación (ESLint)**:
  ```bash
  npm run lint
  ```
- **Ejecución local del backend en red LAN**:
  ```bash
  npm --workspace @melodify/api run dev
  ```
- **Suite completa de pruebas y cobertura**:
  ```bash
  npm test
  npm --workspace @melodify/api exec -- vitest run --coverage
  ```

## 4. Comprobación del comando de verificación de Construction

Comando registrado en `verification-command.txt`:

```bash
npm run typecheck && npm run lint && npm test && npm --workspace @melodify/api exec vitest run --coverage
```

> Nota: al usar `npm --workspace @melodify/api exec vitest run --coverage` sin `--`, npm consume la bandera `--coverage` antes de pasarla a Vitest; para emitir el informe de cobertura v8 y validar explícitamente los umbrales `80/80/80/70`, invocar `npm --workspace @melodify/api exec -- vitest run --coverage` (o `npm --workspace @melodify/api test`).

## 5. Resolución de problemas comunes

| Síntoma | Causa probable | Acción correctiva |
|---|---|---|
| `P1001: Can't reach database server at localhost:55432` | El contenedor `melodify-postgres` o Docker Desktop está detenido. | Ejecutar `docker compose -f apps/api/docker-compose.yml up -d` y verificar `docker compose -f apps/api/docker-compose.yml ps`. |
| Conflicto de puertos en Postgres | Postgres nativo escuchando en `5432`/`5433`. | Mantener el mapeo `55432:5432` de `apps/api/docker-compose.yml` y confirmar con `Get-NetTCPConnection -LocalPort 55432`. |
| `Unknown cli config "--coverage"` en `npm exec` | Falta el separador `--` entre `npm exec` y `vitest`. | Usar `npm --workspace @melodify/api exec -- vitest run --coverage`. |
| Error `A dynamic import callback was invoked without --experimental-vm-modules` en Jest | Uso de `await import(...)` en una prueba bajo `jest-expo`. | Reemplazar por importación estática al inicio del archivo `.test.ts(x)`. |
| Desfase de medianoche en `activity` | Zona horaria distinta en el runner. | `jest.config.js` fija `process.env.TZ = "Europe/Madrid"` en el proceso padre antes de crear workers. |
| Fallo de tipos por `@prisma/client` desactualizado | Cliente Prisma no regenerado tras actualizar `schema.prisma`. | Ejecutar `npm run -w @melodify/api db:generate`. |
