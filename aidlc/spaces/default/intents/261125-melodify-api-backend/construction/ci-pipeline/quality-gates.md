# Puertas de calidad CI — `261125-melodify-api-backend`

## Sources

- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u1-schema-base/code-generation/code-summary.md`
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u2-contracts/code-generation/code-summary.md`
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u3-api-skeleton/code-generation/code-summary.md`
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u4-api-social/code-generation/code-summary.md`
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u5-app-adapter/code-generation/code-summary.md`
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/build-and-test/build-and-test-summary.md`
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/build-and-test/test-results.md`

## Puertas bloqueantes de merge (`.github/workflows/ci.yml`)

| Puerta | Comando / Herramienta | Criterio de bloqueo | Evidencia en Build and Test (`test-results.md`) |
|---|---|---|---|
| **Formato de commits y título PR** | `commitlint` (`.commitlintrc.json`) | Exit `0`; obliga a Conventional Commits | Configurado en `commit-lint` y `code-quality` |
| **Compilación estricta TypeScript** | `npm run typecheck` (`tsc -b` tras `db:generate`) | Exit `0`, `strict: true` sin errores | Pasó (`exit 0`) |
| **Linter y fronteras de paquete** | `npm run lint` (`eslint .`) | Exit `0`, `0` errores | Pasó (`exit 0`) |
| **Pruebas móviles y contratos + cobertura** | `npm test` (`jest --coverage`) | `100 %` suites en verde y `>= 80 %` líneas por árbol en `app/src/**` y `packages/*/src/**` | Pasó (`109/109` suites, `1116/1116` tests, `92.44 %` líneas) |
| **Migraciones, pruebas reales API y cobertura** | `npm --workspace @melodify/api run db:deploy` + `npm --workspace @melodify/api exec -- vitest run --coverage` sobre `postgres:16-alpine` (`TEST_DATABASE_URL`) | `100 %` archivos en verde y `>= 80 %` líneas / sentencias / funciones y `>= 70 %` ramas en `apps/api/src/**` excl. `src/server.ts` | Pasó (`15/15` archivos, `146/146` tests, `93.74 %` líneas / `93.73 %` stmts / `96.64 %` funcs / `86.45 %` ramas) |

## Restricción de umbrales

Ninguna configuración (`jest.config.js` ni `apps/api/vitest.config.mts`) reduce umbrales ni omite suites en CI. La regla del equipo (`team.md` §Way of Working) bloquea todo merge con cualquiera de las cinco puertas en rojo.
