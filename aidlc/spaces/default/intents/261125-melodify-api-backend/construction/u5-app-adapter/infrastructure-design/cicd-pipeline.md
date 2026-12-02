# Integración continua y entrega — `u5-app-adapter`

## Sources

- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u5-app-adapter/nfr-design/security-design.md`: frontera de bundle móvil, TypeScript estricto y umbrales de prueba (`NFR1.3`, `NFR8.1`).
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u5-app-adapter/nfr-design/logical-components.md`: cobertura de pruebas de `app/src/data/` y `packages/app-session/`.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/domain-design/components.md`: límites del componente móvil dentro del monorepo.
- `aidlc/spaces/default/memory/team.md`: rama `develop` / `main`, Conventional Commits, PRs y puertas CI obligatorias.

## Puertas de integración continua (`.github/workflows/ci.yml`)

Toda contribución de `u5-app-adapter` se valida en rama `feat/backend-api` / PR hacia `develop` mediante las puertas existentes del repositorio, **sin añadir compilación EAS ni despliegue continuo remoto**:

| Puerta CI / Verificación | Comando | Alcance para `u5-app-adapter` | Criterio de paso (`NFR8.1`) |
|---|---|---|---|
| **Formato de commits / PR** | `commitlint` | Título de PR y commits con formato Conventional Commits | Salida `0`. |
| **Compilación TypeScript** | `npm run typecheck` (`tsc -b`) | Valida tipos compartidos `@melodify/contracts` hacia `app/` y `packages/app-session/` | Salida `0`, `strict: true` sin errores. |
| **Reglas estáticas y frontera** | `npm run lint` (`eslint .`) | Verifica fronteras ESLint (cero imports desde `apps/api/**`, cero imports runtime prohibidos en móvil) | Salida `0`, 0 errores ni advertencias bloqueantes. |
| **Suite móvil con cobertura** | `npm test` (`jest --coverage`) | Pruebas unitarias y de pantalla de `app/src/data/`, `packages/app-session/` y pantallas cableadas con `fetch` simulado (sin red ni Spotify en vivo) | 100 % pruebas en verde y cobertura **>= 80 % de líneas en `app/src/**`**. |
| **Suite servicio (integridad global)** | `npm --workspace @melodify/api exec -- vitest run --coverage` | Confirma que no hubo regresiones en `apps/api` ni `packages/contracts` | 100 % pruebas en verde y suelo `80/80/80/70`. |

## Estrategia de secretos, despliegue y rollback

- **Secretos en CI y repositorio**: cero secretos en el cliente; `EXPO_PUBLIC_API_URL` en `app/.env.example` se deja vacía como documentación. Las pruebas Jest de `u5-app-adapter` no dependen de variables ni servidores externos activos.
- **Publicación**: no hay pipeline de tiendas (App Store / Google Play) ni EAS; tras aprobar el PR hacia `develop` (y squash eventual a `main`), la prueba de aceptación final se verifica en Expo Go en red local contra PostgreSQL y `apps/api` en el portátil.
- **Rollback**: al no tocar esquema PostgreSQL ni migraciones, el rollback de `u5-app-adapter` consiste en revertir el commit squash en `develop` sin impacto en datos persistidos.

## Assumptions & Open Questions

None. Alinea íntegramente `team.md` §Way of Working y §Deployment con `.github/workflows/ci.yml`.
