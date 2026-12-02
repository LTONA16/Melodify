# Plan de generación de código — u2-contracts

## Summary

- Builds: la superficie compartida de `@melodify/contracts` — tipos canónicos con alias de compatibilidad y esquemas Zod de petición, respuesta, error y paginación.
- Touches: `packages/contracts/src/{auth,views,errors,pagination,health,schemas,index}.ts`, `jest.config.js` y ajustes mínimos de compatibilidad en `apps/api`.
- Tests: ≈20 pruebas unitarias de esquema con Jest (una por grupo de reglas de negocio más camino feliz por forma) y verificación de tipos con `tsc -b`.

## Contexto y alcance

U2 es la unidad `library` que publica la única fuente de formas de `@melodify/contracts` (C2). No implementa rutas, base de datos ni efectos de negocio: solo declara los tipos de memoria y los esquemas Zod que el servicio (U3, U4) y la app (U5) consumen. La fuente de verdad de las formas es `functional-design/entities.md`; la de las decisiones, `functional-design/rules.md`; la de los flujos, `functional-design/functional-spec.md`; la superficie HTTP está en `inception/contract-design/contract-summary.md` (C2 y C4). El paquete ya existe (brownfield) con un subconjunto de formas; este trabajo lo completa y alinea con la forma canónica sin romper a los consumidores ya escritos.

## Decisiones de forma (canónica + alias)

| Forma | Decisión | Motivo |
|---|---|---|
| `UserView` | `id` obligatorio (canónico) y `userId` opcional (alias). Se añaden `bio?`, `avatarUrl?`. | BR6.3, NFR9.2: la migración de consumidores es de U3/U4/U5; el alias no rompe lo ya escrito. |
| `OpinionView` | `opinionId` se conserva; `work: WorkView` es la forma canónica y `workId`/`workTitle`/`workArtist` quedan opcionales. | `entities.md` CTR-012; BR6.3. `coverUrl` no viaja. |
| `ErrorEnvelope` | `error.field?` canónico y `error.details[]?` como alias aditivo. | BR2.1, BR6.3. |
| `CursorPage` | Alias tipado de `Paginated<T>` (`items`, `nextCursor`). | BR3.1, BR3.2, NFR5.4. |
| `handle` de entrada | 3–30, `[A-Za-z0-9_]`; la normalización a minúsculas la hace el servicio. `canonicalHandleSchema` (respuesta) exige `[a-z0-9_]`. | BR1.1, NFR5.2; `security-design.md` fija el patrón canónico en minúsculas y la entrada con mayúsculas se normaliza. |
| `RegisterInput` | `consentAccepted: true` literal obligatorio. | BR1.2, NFR10.1. La persistencia de la evidencia es de U3 (C1), no de U2. |

## Trazabilidad requisito → paso

U2 no implementa historias de usuario: es una unidad habilitadora (`unit-of-work-story-map.md` §Unidades habilitadoras). La trazabilidad se hace contra las reglas y requisitos que el contrato materializa.

| Requisito | Dónde se cumple | Paso |
|---|---|---|
| BR1.1–BR1.4, NFR1.1, NFR2.1–NFR2.2, NFR5.2 | `auth.ts` + `schemas.ts` (`userViewSchema`, `sessionViewSchema`, `handleSchema`, `canonicalHandleSchema`) | 3, 5 |
| BR2.1–BR2.3, NFR1.3, NFR9.5 | `errors.ts`, `index.ts`, separación raíz/`./schemas`, regla de frontera de ESLint | 3, 5, 9 |
| BR3.1–BR3.2, NFR5.4, NFR6.1 | `pagination.ts` + `paginationQuerySchema`, `cursorPageSchema` | 3, 5 |
| BR4.1–BR4.3, NFR5.1 | `views.ts` (`WorkView`, `OpinionView`) + `workViewSchema`, `opinionViewSchema`, `opinionInputSchema` | 3, 5 |
| BR5.1–BR5.3 | `views.ts` (`CommentInput`, `CommentView`, `LikeView`, `LikeList`, `ToggleResult`, `ActivityView`) + sus esquemas | 3, 5 |
| BR6.1, NFR5.3 | `isoTimestampSchema` en todas las fechas | 5 |
| BR6.2–BR6.3, NFR9.1–NFR9.2 | Alias opcionales en `UserView`, `OpinionView`, `ErrorEnvelope` | 3, 5 |
| BR7.1–BR7.2, NFR7.1, NFR10.2 | `health.ts` + `healthResponseSchema`; ausencia de secretos en las vistas | 3, 5 |
| NFR1.2, NFR8.1–NFR8.3 | Esquemas Zod como única validación; `tsc -b`, ESLint y pruebas | 2, 4, 6, 9 |
| NFR10.1 | `RegisterInput.consentAccepted` literal `true` | 3, 5 |

## Testing Contract

```json
{
  "version": 1,
  "methodology": "test-after",
  "source": "team",
  "ordering": "implementamos cada capa (configuración, utilidad, módulo, ruta o pantalla) y después escribimos y ejecutamos las pruebas de esa capa antes de pasar a la siguiente.",
  "scope": "feature",
  "test_strategy": "minimal",
  "project_type": "brownfield",
  "applicable_notes": [
    {
      "layer": "org",
      "text": "We treat tests as a first-class deliverable in every Bolt. The specific\nmethodology (TDD, BDD, ATDD, or classic test-after) is affirmed at\npractices-discovery and recorded in `team.md` under this heading with explicit\n`Methodology` and `Ordering` fields; Code Generation resolves those fields\nindependently from coverage, tooling, and scope notes.\n\nWhen no posture has been affirmed, our default per scope is:\n- **Methodology**: test-after\n- **Ordering**: implement each applicable testable layer, then write and run\n  that layer's tests.\n- `mvp`, `enterprise`, `feature`, `infra`, `classic` add an 80% line-coverage\n  floor and CI execution before merge.\n- `bugfix`, `security-patch` add a targeted regression for the specific\n  bug/vulnerability and require the existing suite to remain green.\n- `express` uses the Minimal strategy: requirement-driven unit tests (one per\n  requirement, with a happy-path floor per component); existing tests remain\n  green.\n- `poc`, `refactor`, `workshop` add no extra new-test floor and require the\n  existing suite to remain green.\n\nThe active `Test Strategy` still applies in every scope and determines test\nvolume/types. Scope floors are additive; they never reduce or replace the\nselected strategy.\n\nBuild and Test verifies defined coverage floors and affirmed quality targets;\nthey may not be weakened to make a step pass.\n\nAffirm a stricter posture in `team.md` if the team commits to one."
    },
    {
      "layer": "team",
      "text": "- **Methodology**: test-after\n- **Methodology evidence**: el equipo afirmó en la entrevista de este intento (Q3, opción A) mantener `test-after` para todo el repositorio, incluido `apps/api`. La línea base de `team.md` ya fijaba esa cadencia y el barrido de código no mostró una cadencia contradictoria: Jest con `jest-expo` en la app y Vitest en el servicio son herramientas, no un cambio de metodología.\n- **Ordering**: implementamos cada capa (configuración, utilidad, módulo, ruta o pantalla) y después escribimos y ejecutamos las pruebas de esa capa antes de pasar a la siguiente.\n- **Herramientas**: Jest con `jest-expo` y `@testing-library/react-native` para la app y los paquetes móviles; Vitest con cobertura v8 para `apps/api`. Son puertas de CI `npm run typecheck`, `npm run lint`, `npm test` y el job de Vitest con PostgreSQL de servicio y `TEST_DATABASE_URL`.\n- **Cobertura**: umbral afirmado del **80 % de líneas sobre `app/src/**`**, medido con `--coverage` y excluyendo configuración generada, assets y ficheros de arranque. Para `apps/api` se afirma como puerta de equipo el **80 % de líneas, sentencias y funciones y 70 % de ramas sobre `apps/api/src/**`, sin `server.ts`**. No se baja ningún umbral para hacer pasar una etapa.\n- **Qué se prueba**: la lógica de estado y las pantallas en sus estados (vacío, carga, error, sin Spotify y sin conexión); en el servicio, salud, registro y acceso, renovación de sesión y las reglas de contenido sobre la base de prueba local. Ninguna prueba de la app sale a la red ni necesita credenciales de Spotify reales.\n- **Dobles de prueba**: las llamadas a la API de Spotify se sustituyen por dobles; las pruebas del servicio usan `TEST_DATABASE_URL`, una base PostgreSQL local de prueba, sin servicios externos.\n- **Qué no se prueba automáticamente**: el recorrido real en los dos dispositivos de la misma red local. Eso es verificación manual y sigue siendo el criterio de terminado de esta entrega.\n- **Pruebas que no valen**: nada de aserciones que siempre pasan, ni pruebas de pantalla que solo comprueben que el componente monta sin mirar el estado que se afirma."
    }
  ],
  "obligations": {
    "strategy": "minimal",
    "strategy_volume": [
      "One verifiable test per requirement at the narrowest effective level.",
      "At least one happy-path unit test per component.",
      "Unit tests are the default; a bugfix/security scope floor may require an integration or E2E regression when that is the narrowest level that reproduces the defect."
    ],
    "scope_floor": [
      "Meet an 80% line-coverage floor.",
      "Run the selected tests in CI before merge."
    ],
    "combination_rule": "Apply every selected-strategy obligation and every scope-floor obligation; neither replaces the other, and a targeted scope regression may add the narrowest necessary test type beyond the strategy default."
  },
  "plan_profile": {
    "methodology": "test-after",
    "runner_step": "Verify the existing test runner/configuration and record the exact unit-scoped command.",
    "runner_ready_before_first_test": true,
    "testable_layers": [
      "Data model / database behavior",
      "Repository / data access",
      "Business logic",
      "API / endpoint",
      "Frontend behavior"
    ],
    "steps": [
      "Project structure and production configuration skeleton.",
      "Verify the existing test runner/configuration and record the exact unit-scoped command.",
      "Data model / database behavior - implement.",
      "Data model / database behavior - write and run its tests after implementation.",
      "Repository / data access - implement.",
      "Repository / data access - write and run its tests after implementation.",
      "Business logic - implement.",
      "Business logic - write and run its tests after implementation.",
      "API / endpoint - implement.",
      "API / endpoint - write and run its tests after implementation.",
      "Frontend behavior - implement.",
      "Frontend behavior - write and run its tests after implementation.",
      "Environment/build configuration.",
      "Documentation and traceability."
    ]
  },
  "input_sha256": "sha256:7ad031b6711da0fab6d195e1569b41dd9ebf06075903df97d1d17824a1c08e41",
  "contract_sha256": "sha256:8c8ed33fa1f15ef137bf534b648dbb959430fb383bba04891897206b332acb9d"
}
```

Las capas `Data model / database behavior`, `Repository / data access` y `Frontend behavior` no aplican a una librería de formas: se omiten sin alterar la metodología `test-after`. La `Business logic` de U2 es la validación de forma y la `API / endpoint` es el contrato de petición/respuesta; ambas se implementan y se prueban en ese orden.

## Pasos de implementación

### Step 1 — Estructura del paquete y configuración de producción

- [ ] Revisar `packages/contracts/package.json`: mantener `exports` raíz (`./src/index.ts`) y subpath `./schemas` (`./src/schemas.ts`), `peerDependencies.zod: 4.6.7`, sin dependencias nuevas de runtime (NFR8.4, NFR9.4, NFR9.5).
- [ ] Revisar `packages/contracts/tsconfig.json`: `rootDir: ./src`, `outDir: ./dist`, incluido en la solución `tsconfig.json` raíz (ya está).
- [ ] Confirmar que la raíz del paquete exporta solo tipos y que `./schemas` es el único runtime de validación (BR2.3).

### Step 2 — Verificar el runner y registrar el comando unit-scoped

- [ ] Verificar que Jest ya cubre `packages/*/src/**/*.test.{ts,tsx}` con el preset `jest-expo` y el `moduleNameMapper` de `@melodify/contracts`.
- [ ] Registrar en `unit-test-instructions.md` el comando exacto de la unidad (sin comando de proyecto completo) y el comando de tipos.
- [ ] Confirmar que no hace falta Vitest para esta unidad: las pruebas de forma son unitarias y puras, sin base de datos ni red.

### Step 3 — Capa de tipos (contratos de memoria) — implementar

- [ ] `src/auth.ts`: `UserView` con `id` canónico y `userId?` alias, `bio?`, `avatarUrl?`; `RegisterInput` con `consentAccepted: true`; `LoginInput`, `RefreshInput`, `SessionView` alineados con `entities.md`.
- [ ] `src/views.ts`: añadir `WorkView`, `OpinionInput`, `CommentInput`, `ActivityView`, `ToggleResult` y `ApiRequest` (tipo abstracto); completar `OpinionView` con `work: WorkView` canónico y `workId?`/`workTitle?`/`workArtist?` alias; mantener `AuthorView`, `AuthorDetailView`, `CommentView`, `LikeView`, `LikeList`, `FollowingList`, `ToggleLikeResult`, `ToggleFollowResult`.
- [ ] `src/errors.ts`: añadir `field?: string` al sobre y `ErrorEnvelope` como alias de `ApiErrorBody`; conservar `details?` como alias aditivo.
- [ ] `src/pagination.ts`: añadir `CursorPage<T>` como alias de `Paginated<T>`; conservar `DEFAULT_PAGE_SIZE = 20` y `MAX_PAGE_SIZE = 50`.
- [ ] `src/health.ts`: sin cambios de forma (`HealthResponse`).
- [ ] `src/index.ts`: exportar los nuevos tipos; mantener la raíz libre de runtime.

### Step 4 — Capa de tipos — escribir y ejecutar sus pruebas (después de implementar)

- [ ] `packages/contracts/src/views.test.ts`: fixtures tipados que construyan cada forma canónica y sus alias (`UserView` con y sin `userId`; `OpinionView` con `work` y con alias; `ToggleResult`; `ActivityView`; `ApiRequest`); la compilación con `tsc -b` es la aserción de tipos.
- [ ] Verificar que un `UserView` con solo `userId` (sin `id`) no compila, y que uno con `id` y `userId` sí (NFR9.2).
- [ ] Ejecutar el comando unit-scoped de Jest y `tsc -b` de la unidad.

### Step 5 — Capa de esquemas Zod (validación de API) — implementar

- [ ] `src/schemas.ts`:
  - [ ] `isoTimestampSchema` y `healthResponseSchema` se conservan.
  - [ ] `apiErrorBodySchema`: añadir `field: z.string().min(1).optional()` y conservar `details`.
  - [ ] `handleSchema`: 3–30, `[A-Za-z0-9_]`; añadir `canonicalHandleSchema` con `[a-z0-9_]` para respuestas.
  - [ ] `displayNameSchema`: 1–40 no solo espacios; `passwordSchema`: 8–128 no solo espacios.
  - [ ] `registerBodySchema`: añadir `consentAccepted: z.literal(true)`.
  - [ ] `userViewSchema`: `id`, `userId?`, `handle` canónico, `displayName`, `bio?`/`avatarUrl?` nullable, `createdAt` ISO.
  - [ ] `workViewSchema`, `opinionViewSchema` (con `work` y alias), `opinionInputSchema` (rating 0.5–5 múltiplo de 0.5; text 1–2000 no blanco), `commentInputSchema` (1–1000, `idempotencyKey?`), `commentViewSchema`, `likeViewSchema`, `likeListSchema`, `toggleLikeResultSchema`, `toggleResultSchema`, `activityViewSchema` (kind enum y `subject` nullable), `cursorPageSchema(itemSchema)`.
  - [ ] `paginationQuerySchema`: mantener `cursor?` (máx. 512) y `limit` 1–50 por defecto 20.
  - [ ] `authorViewSchema`, `authorDetailViewSchema`, `followingListSchema`, `toggleFollowResultSchema`, `handleParamsSchema` se conservan.
- [ ] Respetar la asimetría de estrictez: esquemas de petición estrictos (`.strict()` o rechazo de campos desconocidos) y de respuesta permisivos (ignoran campos desconocidos), según `security-design.md`.

### Step 6 — Capa de esquemas Zod — escribir y ejecutar sus pruebas (después de implementar)

- [ ] `packages/contracts/src/schemas.test.ts` con pruebas de camino feliz y de rechazo por grupo de reglas (Minimal: una prueba verificable por requisito agrupado, ≈20 en total):
  - [ ] Cuentas: `handle` 3/30 y 2/31; mayúsculas aceptadas en entrada; `consentAccepted` distinto de `true` rechazado; contraseña corta y solo espacios rechazadas.
  - [ ] Errores: sobre con y sin `field`; `details` sigue aceptado; error sin `message` rechazado.
  - [ ] Paginación: límite por defecto 20, coerción de texto, 0/51 rechazados; cursor opaco; `nextCursor: null` válido.
  - [ ] Obra y opinión: `type` inválido rechazado; `externalId` conserva mayúsculas/ceros; rating 0.49/5.1/0.75 rechazados y 0.5/5 aceptados; texto 0/2001 rechazado.
  - [ ] Comentario: 0/1001 rechazados; `idempotencyKey` opcional.
  - [ ] Fechas: ISO con zona aceptada; sin zona rechazada.
  - [ ] Vistas sociales: `followedByMe`/`likedByMe`/`isOwn` booleanos; contadores no negativos.
  - [ ] Salud: `ok/up` y `degraded/down` aceptados; estado inválido rechazado.
- [ ] Ejecutar el comando unit-scoped de Jest; registrar el resultado.

### Step 7 — Compatibilidad con consumidores existentes — implementar

Cambios mínimos y justificados por la forma canónica; se nombran aquí porque el workspace debe seguir compilando (regla de brownfield de la etapa). No se adelanta la migración funcional de U3/U4/U5.

- [ ] `apps/api/src/modules/auth/service.ts`: `toUserView` añade `id: user.id` y conserva `userId: user.id` (alias aditivo).
- [ ] `apps/api/src/modules/auth/service.ts`: `RegisterData` acepta `consentAccepted` (la evidencia se persistirá en U3; U2 no toca la base).
- [ ] `apps/api/test/contracts.test.ts`: actualizar fixtures (`userViewSchema` con `id`; `registerBodySchema` con `consentAccepted: true`; límite de `handle` 31; caso de `field` en el sobre).
- [ ] `apps/api/test/auth.test.ts`: añadir `consentAccepted: true` a todas las peticiones de registro (incluida la prueba de límite) y afirmar `session.user.id`.
- [ ] No se tocan `apps/api/test/users.test.ts` ni las vistas de autor, que no cambian.

### Step 8 — Compatibilidad — actualizar y ejecutar sus pruebas (después de implementar)

- [ ] Ejecutar `tsc -b` sobre el workspace para comprobar que `packages/contracts`, `app` y `apps/api` compilan con las formas nuevas.
- [x] Ejecutar la suite de contrato del API (`apps/api/test/contracts.test.ts`) si el PostgreSQL de prueba local está disponible; si no, registrar en `code-summary.md` que queda para Build and Test. (Ejecutada: 22 pruebas en verde sin necesidad de base.)
- [ ] Confirmar que las pruebas existentes de `apps/api/test/auth.test.ts` y `users.test.ts` siguen verdes en Build and Test.

### Step 9 — Configuración de build/cobertura

- [ ] `jest.config.js`: incluir `packages/contracts/src/**/*.{ts,tsx}` en `collectCoverageFrom` (quitar la exclusión `!packages/contracts/**`) y añadir `"./packages/contracts/src/**": { lines: 80 }` a `coverageThreshold` (NFR8.2, NFR8.3; hallazgo Mayor de Infrastructure Design).
- [ ] Actualizar el comentario de `jest.config.js` que decía que los contratos se prueban con Vitest: ahora se prueban con Jest en `packages/contracts/src/*.test.ts`.
- [ ] Mantener los umbrales existentes de `app/src/**` y `apps/api/src/**` sin cambios.
- [ ] `tsconfig.json` raíz: confirmar que `packages/contracts` sigue referenciado (ya está).

### Step 10 — Documentación y trazabilidad

- [x] `code-summary.md`: archivos creados/modificados, decisiones de forma canónica/alias, resultado de pruebas y cobertura, y pruebas no ejecutadas con su motivo.
- [x] `source-manifest.json`: rutas de `packages/contracts/src/**`, `jest.config.js` y los archivos de `apps/api` tocados en el Step 7.
- [x] `traceability.json` con `aidlc engine sensor-traceability --stage code-generation --output-path ... --write-upstream`; cada `OK` apunta a un archivo real del workspace.

## Comandos de la unidad

- Pruebas de la unidad: `npx jest --testPathPattern "packages/contracts/src"`
- Pruebas con cobertura (puede fallar solo por el umbral global si el resto del proyecto no se mide): `npx jest --testPathPattern "packages/contracts/src" --coverage`
- Tipos de la unidad: `npx tsc -b packages/contracts`
- Tipos del workspace (compatibilidad): `npm run typecheck`

## Riesgos y compatibilidad

- **Consumidores existentes**: `apps/api` ya construye `UserView` con `userId` y registra sin consentimiento. El Step 7 añade `id` y actualiza las pruebas; la persistencia del consentimiento y la migración a `id` en la lógica de negocio son de U3/U4/U5.
- **Umbral de cobertura**: añadir `packages/contracts/src/**` a Jest puede fallar si las pruebas no cubren el 80 % de líneas. Las pruebas del Step 6 deben cubrir las ramas de validación; no se baja el umbral.
- **Alias**: `userId`, `workId`, `workTitle`, `workArtist` y `details[]` son opcionales y transitorios; el código nuevo usa `id`, `work` y `field` (BR6.3).
- **Sin secretos**: ninguna forma declara contraseña, hash, refresh fuera de `SessionView`, token de Spotify ni client secret (NFR1.1, NFR10.2).
