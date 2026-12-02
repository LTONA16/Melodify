# Resumen de código — u2-contracts

> Unidad `library` que publica la superficie compartida de `@melodify/contracts`: tipos canónicos con alias de compatibilidad y esquemas Zod de petición, respuesta, error y paginación. No añade rutas, base de datos ni efectos de negocio.

## Archivos creados o modificados

| Archivo | Cambio |
|---|---|
| `packages/contracts/src/auth.ts` | `UserView` con `id` canónico y `userId?`/`bio?`/`avatarUrl?`; `RegisterInput.consentAccepted: true`; `SessionView`, `LoginInput`, `RefreshInput` alineados con `entities.md`. |
| `packages/contracts/src/views.ts` | `WorkView`, `OpinionInput`, `CommentInput`, `ActivityKind`, `ActivityView`, `ToggleResult`, `HttpMethod` y `ApiRequest`; `OpinionView` con `work: WorkView` canónico y `workId?`/`workTitle?`/`workArtist?` como alias. |
| `packages/contracts/src/errors.ts` | `field?: string` en el sobre de error y `ErrorEnvelope` como alias de `ApiErrorBody`; `details[]` se conserva como alias aditivo. |
| `packages/contracts/src/pagination.ts` | `CursorPage<T>` como alias de `Paginated<T>`; `DEFAULT_PAGE_SIZE = 20` y `MAX_PAGE_SIZE = 50` sin cambios. |
| `packages/contracts/src/schemas.ts` | `canonicalHandleSchema`, `handleSchema` 3–30 `[A-Za-z0-9_]`, `consentAccepted: z.literal(true)`, `field` en `apiErrorBodySchema`, `workViewSchema`, `opinionViewSchema`, `opinionInputSchema`, `commentInputSchema`/`commentViewSchema`, `likeViewSchema`/`likeListSchema`, `toggleResultSchema`, `activityViewSchema`, `cursorPageSchema(itemSchema)` y el resto de esquemas de la unidad. Peticiones estrictas, respuestas permisivas. |
| `packages/contracts/src/views.test.ts` | Nuevo: fixtures tipados de cada forma canónica y de sus alias; `tsc -b` es la aserción de tipos. |
| `packages/contracts/src/schemas.test.ts` | Nuevo: pruebas de camino feliz y de rechazo por grupo de reglas (cuentas, errores, paginación, obra y opinión, comentarios, fechas, vistas sociales, salud). |
| `jest.config.js` | `packages/*/src/**` entra en `collectCoverageFrom` y `"./packages/contracts/src/**": { lines: 80 }` en `coverageThreshold`; comentario de cabecera actualizado a Jest. |
| `apps/api/src/modules/auth/service.ts` | `toUserView` añade `id: user.id` conservando `userId` como alias; `RegisterData` acepta `consentAccepted`. |
| `apps/api/test/contracts.test.ts` | Fixtures con `id` y `consentAccepted: true`; límite de `handle` en 31; caso de `field` en el sobre. |
| `apps/api/test/auth.test.ts` | `consentAccepted: true` en todas las peticiones de registro y afirmación de `session.user.id`. |

`packages/contracts/src/index.ts` y `packages/contracts/src/health.ts` no cambiaron: la raíz ya reexportaba con `export *` y `HealthResponse` no requería ajustes.

## Decisiones de implementación

- **Forma canónica con alias aditivos.** `UserView.id`, `OpinionView.work` y `ErrorEnvelope.field` son la forma nueva; `userId`, `workId`/`workTitle`/`workArtist` y `details[]` quedan opcionales y marcados `@deprecated`. No hay dos verdades contradictorias: el código nuevo escribe la forma canónica y el alias solo evita romper consumidores ya escritos (BR6.3, NFR9.2).
- **Handle de entrada frente a handle de respuesta.** `handleSchema` (entrada) acepta mayúsculas y el servicio normaliza; `canonicalHandleSchema` (respuesta) exige `[a-z0-9_]`. Así la validación de registro no filtra la política interna y la vista siempre viaja normalizada (BR1.1, NFR5.2).
- **Asimetría de estrictez.** Los esquemas de petición son `z.strictObject` y rechazan campos desconocidos; los de respuesta son `z.object` y descartan lo desconocido sin reenviarlo. Deja crecer `/api/v1` de forma aditiva sin abrir la puerta a que un campo sensible se cuele en una respuesta (NFR1.1, NFR9.1).
- **Fechas con zona.** Todas las marcas de tiempo usan `isoTimestampSchema` (ISO 8601 con `Z` u offset), no `Date.parse` suelto (BR6.1, NFR5.3).
- **Consentimiento como literal.** `consentAccepted: z.literal(true)` en la petición y `true` en el tipo: omitirlo o enviarlo distinto de `true` no valida. La persistencia de la evidencia es de U3 (BR1.2, NFR10.1).
- **Sin cambios funcionales en el servicio.** `apps/api` solo recibe lo mínimo para seguir compilando y pasando sus pruebas: `id` en la vista y el campo de consentimiento en el tipo de registro. La migración funcional es de U3/U4/U5.

## Resultado de las pruebas

| Comando | Resultado |
|---|---|
| `npx jest --testPathPattern "packages/contracts/src"` | 2 suites, **34 pruebas, todas en verde**. |
| `npx tsc -b packages/contracts` | Sin errores. |
| `npx vitest run test/contracts.test.ts` (en `apps/api`) | **22 pruebas, todas en verde**. |
| `npx jest --testPathPattern "packages/contracts/src" --coverage --collectCoverageFrom="packages/contracts/src/**/*.ts"` | `schemas.ts` y `pagination.ts` al **100 %** de líneas, sentencias, ramas y funciones. `auth.ts`, `errors.ts`, `views.ts`, `health.ts` e `index.ts` solo declaran tipos y constantes sin sentencias ejecutables por prueba, así que no aportan denominador. Umbral de la unidad (80 % de líneas) cumplido. |

El suelo de cobertura de todo el proyecto (80 % en `app/src/**`, 80 % de líneas/sentencias/funciones y 70 % de ramas en `apps/api/src/**`) lo mide **Build and Test** sobre la suite completa ensamblada: una corrida unit-scoped no lo juzga.

## Pruebas escritas pero no ejecutadas en esta etapa

| Prueba | Motivo |
|---|---|
| `apps/api/test/auth.test.ts` | No se puede ejecutar en este checkout: el paquete `@fastify/jwt`, que el servicio declara en `apps/api/package.json`, no está instalado en `node_modules`. La suite carga `src/app.ts`, que importa ese módulo, y falla antes de ejecutar una sola prueba. Es una dependencia de U3, no un defecto de U2. La verifica Build and Test. |
| `apps/api/test/users.test.ts` | Igual que la anterior: arrastra `@fastify/jwt` y `@node-rs/argon2`, ninguno instalado aquí. |
| `npm run typecheck` sobre el workspace | Falla por los mismos módulos ausentes (`@fastify/jwt`, `@node-rs/argon2`) en `apps/api/src/plugins/auth.ts`, `apps/api/src/lib/passwords.ts` y las rutas que leen `request.user`. Ninguno de los errores está en `packages/contracts` ni en los archivos que U2 tocó; `npx tsc -b packages/contracts` compila limpio. Queda registrado para Build and Test. |

## Desviaciones del plan

- **Step 8, tipos del workspace.** El plan pedía `tsc -b` sobre todo el workspace para comprobar que `app` y `apps/api` compilan con las formas nuevas. La comprobación se hizo y falla solo por dependencias no instaladas de `apps/api` (arriba), no por las formas del contrato. No se instalaron dependencias: el plan no lo pide y no hay red garantizada en este entorno.
- **Sin cambios en `index.ts` ni `health.ts`.** El plan los listaba como revisión; ambos ya estaban en la forma necesaria, así que no se editaron.
