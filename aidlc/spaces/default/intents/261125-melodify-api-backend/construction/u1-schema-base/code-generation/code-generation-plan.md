## Summary

- Builds: Esquema Prisma y migración aditiva de U1 con su reversión, más pruebas de restricciones sobre PostgreSQL local.
- Touches: `apps/api/prisma/schema.prisma`, `apps/api/prisma/migrations/20261130054500_schema_contract_u1/`, `apps/api/test/schema-u1.test.ts` y los artefactos de registro de U1.
- Tests: 12 pruebas de esquema sobre PostgreSQL real (Minimal, una por requisito o regla crítica), sin servicios externos.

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

## Alcance y supuestos

- U1 es una unidad `spec` en un repositorio brownfield: no crea pantallas, rutas HTTP, lógica de negocio ni paquetes nuevos.
- No se editan las migraciones ya aplicadas (`20261125214327_init` y `20261127024858_follows_following_index`). El cambio viaja como migración nueva con reversión revisada, según BR7.5 y ADR-006.
- No se bajan los umbrales de cobertura ni se relaja TypeScript estricto, ESLint o Prettier para hacer pasar la etapa.
- La app sigue siendo dueña de Spotify con PKCE; el esquema no añade tokens, secretos ni credenciales de Spotify.

## Trazabilidad plan → flujos y reglas

U1 no tiene historias propias en `unit-of-work-story-map.md`; la trazabilidad exigida se hace a los flujos WF-1 a WF-11 y a las reglas que habilita para U3 y U4.

| Paso del plan | Flujo / requisito habilitado | Reglas y decisiones |
|---|---|---|
| Step 1 | WF-1 | BR7.5, DS9.3 |
| Step 2 | WF-1 | BR7.5, DS9.3 |
| Step 3 | WF-1, WF-2, WF-4, WF-7, WF-10 | ENT-001 a ENT-008, BR1.1, BR1.3, BR3.1, BR3.3, BR3.4, BR4.3, BR5.1, BR7.2, DS1.1, DS2.2, DS5.1–DS5.4, DS10.1–DS10.3 |
| Step 4 | WF-1 | BR7.5, DS9.3 |
| Step 5 | WF-1, WF-2, WF-4, WF-6, WF-7, WF-8 | FR1.1, FR1.2, FR3.1, FR3.2, FR5.1, FR5.2, FR6.1, NFR4, NFR5, BR1.1, BR3.3, BR3.5, BR4.1, BR4.3, BR5.1 |
| Step 6 | WF-1 | BR7.5, DS9.3 |
| Step 7 | WF-1 | NFR8, DS8.3 |
| Step 8 | WF-1 | BR7.5, DS9.3 |
| Step 9 | Trazabilidad del intento | NFR8, DS8.2 |

## Pasos de implementación

- [x] Step 1 — Inventariar la base actual y confirmar el delta sin tocar migraciones aplicadas.
  - Confirmar que `apps/api/prisma/schema.prisma` y las dos migraciones existentes son la línea base.
  - Compararlas con `entities.md`, `rules.md`, `functional-spec.md`, `contract-summary.md` C1 y `security-design.md`.
  - Dejar constancia en `code-summary.md` de que no se editan migraciones ya aplicadas.

- [x] Step 2 — Verificar el runner y fijar el comando exacto de esta unidad.
  - Confirmar `apps/api/vitest.config.mts`, `apps/api/package.json` y `apps/api/test/helpers/global-setup.ts`.
  - Comando unitario: `npm --workspace @melodify/api exec vitest run test/schema-u1.test.ts test/db.test.ts`.
  - No añadir umbrales nuevos ni quitar los existentes; la cobertura global se comprueba en Build and Test sobre la suite completa.

- [x] Step 3 — Implementar el modelo de datos/database behavior en `apps/api/prisma/schema.prisma`.
  - `User`: `handle` con longitud máxima 30, `bio` y `avatarUrl` opcionales, `deletedAt` opcional, relación con `ConsentRecord` y columnas temporales `Timestamptz(3)`.
  - `Work`: campos `type` y `externalId`, conservando `workId` como identificador compuesto opaco y sin campos de Spotify.
  - `Opinion`: `rating` SmallInt en décimas 5–50, `text` hasta 2000 caracteres, índices descendentes por `createdAt`/`id` e índice para la actividad por `authorId`/`updatedAt`/`id`.
  - `Comment`: `text` hasta 1000 caracteres, `idempotencyKey` opcional y unicidad compuesta por `(authorId, opinionId, idempotencyKey)`; PostgreSQL permite varios `NULL`, así que los comentarios sin clave siguen siendo legítimos.
  - `Like`, `Follow` y `RefreshToken`: columnas temporales `Timestamptz(3)` y unicidades ya acordadas.
  - Añadir `ConsentRecord` con `id`, `userId` único, `noticeVersion`, `acceptedAt` y borrado en cascada con la cuenta.

- [x] Step 4 — Añadir la migración nueva y su reversión revisada.
  - Crear `apps/api/prisma/migrations/20261130054500_schema_contract_u1/migration.sql` con `ALTER TABLE` aditivos, backfill seguro de filas existentes y creación de `consent_records`.
  - Convertir las valoraciones existentes de 1–5 a décimas 10–50 antes de reemplazar el CHECK `opinions_rating_range` por el rango 5–50.
  - Mantener `follows_no_self` y añadir la restricción CHECK de `Work.type` y la unicidad de `Comment.idempotencyKey` en SQL, porque Prisma no las modela.
  - Crear `apps/api/prisma/migrations/20261130054500_schema_contract_u1/down.sql` con la reversión exacta: retirar columnas, constraints, índices y tabla añadidos, devolver el rating a 1–5 y conservar `follows_no_self`.
  - Documentar en el propio `down.sql` que su aplicación requiere la autorización del PR; no recrear el volumen como reversión.

- [x] Step 5 — Escribir y ejecutar las pruebas de la capa de datos después de implementarla.
  - Crear `apps/api/test/schema-u1.test.ts` con 12 pruebas reales contra `TEST_DATABASE_URL`; cada negativa se aísla en transacción que se deshace.
  - Cubrir: Tablas y `consent_records`, columnas `timestamptz`, handle normalizado, consentimiento por cuenta, tipo de obra, rango de rating, longitud de reseña, opinión única por autor y obra, me gusta duplicado, longitud de comentario, unicidad de `idempotencyKey` con `NULL` permitido, y auto-seguimiento/duplicado de seguimiento.
  - Ejecutar el comando del Step 2 y dejar las pruebas en verde antes de continuar.

- [x] Step 6 — Verificar la reversión sobre PostgreSQL local sin destruir datos de desarrollo.
  - Aplicar la migración nueva con `prisma migrate deploy` sobre `TEST_DATABASE_URL` a través del runner del Step 2.
  - Aplicar `down.sql` sobre una base de comprobación desechable, volver a aplicar las migraciones y confirmar que el esquema queda consistente.
  - Si no hay contenedor disponible, no marcar la reversión como ejecutada: registrarla como pendiente en `code-summary.md` con el motivo.

- [x] Step 7 — Comprobar la configuración y los tipos del servicio.
  - Ejecutar `npm --workspace @melodify/api run typecheck`.
  - No cambiar `vitest.config.mts`, `package.json`, `.env.example` ni `docker-compose.yml` salvo que la migración no pueda aplicarse sin ello; cualquier cambio se nombra en el plan y en `code-summary.md`.

- [x] Step 8 — Producir los artefactos de evidencia de la unidad.
  - Escribir `code-summary.md` con archivos tocados, decisiones, pruebas ejecutadas, pruebas no ejecutadas y desviaciones.
  - Escribir `source-manifest.json` con todos los paths de aplicación creados o modificados por U1.
  - Generar `traceability.json` con `aidlc engine sensor-traceability --stage code-generation --output-path <record>/construction/u1-schema-base/code-generation/traceability.json --write-upstream` y marcar cada ID con su archivo de implementación o prueba.

- [ ] Step 9 — Cerrar la revisión y la entrega de la unidad.
  - Pasar los sensores `required-sections` y `traceability`.
  - Completar el review de `code-generation` con el reviewer declarado.
  - Registrar la finalización con el engine y continuar por el checkpoint de esqueleto cuando corresponda.
