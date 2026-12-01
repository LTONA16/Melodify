# CI/CD — u2-contracts

> Proveniencia: `logical-components.md` (fronteras `contracts/root`, `contracts/schemas`; C2), `security-design.md` (versionado aditivo y frontera de bundle), `functional-spec.md` (WF-12), `contract-summary.md` (C2 y C4), `components.md` (`ContractsComponent`) y la regla de entrega del equipo (`team.md` §Way of Working, §Deployment). U2 es `library`: **no se despliega**. Su «pipeline» es la validación del monorepo que compila el paquete y a sus consumidores, más la gobernanza del cambio de contrato. Este documento describe qué se ejecuta y por qué, no la implementación de los flujos.

## Naturaleza de la entrega

U2 no tiene entorno, ni proceso, ni recurso desplegable. El paquete `@melodify/contracts` vive en `packages/contracts` dentro del monorepo npm workspaces y se resuelve por código fuente (`exports` apunta a `src/*.ts`), sin publicación en registro. Por eso:

- **No hay deploy de U2**: el «despliegue» del proyecto es local (servicio + PostgreSQL en el portátil, app en Expo Go) y lo hacen U3/U4/U5; U2 solo aporta formas.
- **La puerta de calidad de U2 es el CI del monorepo**, que compila el paquete junto con la app y el servicio.
- **El riesgo de U2 no es de runtime sino de compilación y de compatibilidad**: un cambio de forma obliga a recompilar ambos lados (C2).

## Etapas del pipeline

El pipeline se dispara en cada push y cada PR a `main` y `develop` (`.github/workflows/ci.yml`). Para U2 aplican estas etapas:

| Etapa | Comando | Qué valida en U2 | Puerta |
|---|---|---|---|
| Convención de commits | `commitlint` (acción `wagoid/commitlint-github-action`) | Tipo y alcance del commit/PR según Conventional Commits. | Bloquea el merge si falla. |
| Instalación | `npm ci` en la raíz | Resuelve el workspace `@melodify/contracts` y fija `zod@4.6.7` desde el lockfile (NFR8.4). | Bloquea si el lockfile y `package.json` divergen. |
| Typecheck | `npm run typecheck` (`tsc -b`) | Compila el proyecto referenciado `packages/contracts` y a sus consumidores `app` y `apps/api`; verifica las fronteras raíz/`./schemas` (NFR1.3, NFR9.5). | Bloquea si falla. |
| Lint | `npm run lint` (`eslint .`) | Aplica la regla de frontera de `packages/contracts/src/**`: sin `react`, `react-native`, `expo` ni `@melodify/*`; impide arrastrar runtime al bundle móvil (NFR1.3, NFR8.5, NFR9.5). | Bloquea si falla. |
| Pruebas de app y paquetes | `npm test` (`jest --coverage`) | Ejecuta las pruebas de esquemas y vistas de U2 junto con la app; verifica la cadencia `test-after` y el umbral del 80 % de líneas sobre `app/src/**` (NFR8.2, NFR8.3). | Bloquea si falla o baja el umbral. |
| Pruebas del servicio | Vitest en `apps/api` con PostgreSQL de servicio y `TEST_DATABASE_URL` | Comprueba que el servicio revalida con los mismos esquemas y responde con las formas canónicas (NFR1.2). | Bloquea el merge (regla del equipo). |

`typecheck` y `lint` se ejecutan sobre todo el monorepo: un cambio de U2 que rompa a U3, U4 o U5 se detecta aquí, que es justamente la propiedad de C2. No hay una etapa de build ni de empaquetado separada para U2 porque `tsc -b` ya produce las declaraciones (`dist/`) y el consumo en runtime es por fuente dentro del workspace.

## Integración del contrato con el cambio

| Situación | Qué exige el pipeline y la revisión |
|---|---|
| Cambio aditivo (campo opcional nuevo, alias transitorio) | Pasa el CI normal. La revisión confirma que el campo es opcional y que `/api/v1` sigue tolerando consumidores viejos (NFR9.1, NFR9.2). |
| Cambio incompatible (campo obligatorio nuevo, cambio de tipo, retirada de un campo canónico) | No se publica bajo `/api/v1`: obliga a `/api/v2` (NFR9.1). El CI no lo detecta solo; es una decisión de revisión de PR. |
| Retirada de un alias (`userId`, `workId`, `details[]`) | Se planifica como cambio aditivo: primero se deja de usar, luego se retira en una versión posterior (NFR9.2). |

## Estrategia de despliegue y promoción de entornos

No aplica un despliegue de U2. La promoción de entornos del proyecto no existe como entorno remoto: el CI valida y nunca publica (regla del equipo). El «entregable» de U2 se demuestra cuando el servicio y la app compilan y consumen las mismas formas en el recorrido local de dos dispositivos, que es responsabilidad de las unidades consumidoras y del checkpoint de esqueleto del intento.

## Rollback

| Alcance | Procedimiento |
|---|---|
| Código de U2 | `git revert` del squash del Bolt en `develop` (y en `main` si el commit ya viajó en una entrega), y reiniciar el servicio local. No hay artefacto publicado que retirar. |
| Esquema de datos | No aplica a U2: el paquete no toca la base ni posee migraciones. Un cambio de esquema es de U1 y sigue su migración de reversión revisada. |
| Contrato ya consumido | Si un cambio aditivo resultó incompatible, se revierte el commit y se recompilan servicio y app; la forma vuelve a la anterior en el mismo commit. |

## Gestión de secretos en el CI

U2 no maneja secretos. El pipeline no publica en ningún registro, no firma artefactos y no se autentica contra la nube. La única variable sensible del CI del monorepo es `TEST_DATABASE_URL`, que apunta a la base PostgreSQL efímera del job de Vitest y nunca a datos reales. No se commitea `.env` ni tokens; el paquete no declara ninguna variable `EXPO_PUBLIC_*` ni credencial de Spotify.

## Correspondencia con el contrato C2

| Elemento de C2 | Cómo lo protege el pipeline |
|---|---|
| Raíz exporta solo tipos | `tsc -b` + regla de lint de `packages/contracts/src/**` impiden importar runtime de interfaz (NFR1.3, NFR9.5). |
| `./schemas` es el único runtime de validación | `zod@4.6.7` fijado por el lockfile; una sola dependencia de validación (NFR8.4). |
| Consumidores U3, U4, U5 recompilan juntos | `typecheck` sobre el monorepo detecta roturas de C2 en el mismo PR (NFR8.5). |
| Sin React ni red en el bundle móvil | Regla de lint de frontera + pruebas de la app sin salir a la red (NFR9.3). |
