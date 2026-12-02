<!-- INVARIANT: examples are single-line HTML comments so a fresh template parses to total=0 (MEMORY_EMPTY). Do NOT un-comment or split across lines. t100 guards this. -->
> This file is kept up to date automatically while the stage runs. Add observations at the review step, not by editing here directly.

## Interpretations
<!-- example: 2026-05-29T10:14:32Z — chose REST over GraphQL; the consuming team only needs CRUD, revisit if subscriptions land -->

## Deviations
<!-- example: 2026-05-29T10:14:32Z — skipped the optional caching layer the stage prose suggested; the dataset is small enough that it adds risk -->

## Tradeoffs
<!-- example: 2026-05-29T10:14:32Z — picked TDD over BDD this run; the team is unit-first and the domain is well-understood -->

## Open questions
<!-- example: 2026-05-29T10:14:32Z — confirm the retention window with compliance before the next stage hardens the schema -->

- 2026-12-02T01:40:22Z [unit u4-api-social] — Se contrastó `apps/api/src/modules/users/` y `packages/contracts/src/schemas.ts` contra `contract-summary.md`, resolviendo las 5 brechas vía Q1-A..Q5-A: compatibilidad estricta con `ToggleFollowResult`/`AuthorDetailView`/`FollowingList` sin tocar `packages/contracts`, `PATCH /opinions/:id` con `{ rating, text }` estrictos, actividad dual (`opinion_created` + `opinion_edited`), validación de `bio` (<=300) y `avatarUrl` (`http/https` <=512), y eliminación de `Follow`/`RefreshToken`/`ConsentRecord` junto a la anonimización de `User` manteniendo `Opinion`/`Comment`/`Like` atribuidos a `"Cuenta eliminada"`.
- 2026-12-02T01:47:34Z [unit u4-api-social] — Puntos de atención arquitectónicos detectados durante la revisión de diseño funcional para resolver en `nfr-design` y `code-generation`: (1) fijar explícitamente `createdAt = updatedAt = now` al publicar en `opinions/service.ts` para que ninguna opinión sin editar dispare falsos `opinion_edited`; (2) centralizar la comprobación `deletedAt === null` en `app.authenticate` (o helper común) junto con `users/service.ts` para rechazar tokens de cuentas anonimizadas en toda ruta protegida; (3) validar el prefijo de `tieKey` en `decodeCursor` para `/activity` (`422 field: "cursor"`) y verificar `idempotencyKey` (`1..128`) y `bio === ""` vs `null` en `PATCH /users/me`; (4) dejar trazada la diferencia bajo `Q1-A` (`AuthorDetailView` sin `bio`/`avatarUrl` y `FollowingList` sin cursor frente a `C4`) para consumo de `u5-app-adapter`.

- 2026-12-02T13:03:31Z [unit u5-app-adapter] — Revisión consultiva (`NOT-READY`: 1 Crítico, 3 Mayores, 3 Menores) completada sin sobrescribir los 5 artefactos previos de `u5-app-adapter/functional-design/`. Puntos de atención arquitectónicos para resolver en `nfr-requirements`, `nfr-design` y `code-generation`: (1) mantener `opinionId`/`workType` (`"track" | "album"` <-> `"cancion" | "album"`) en `ViewMapper` y `OpinionCardModel` sin romper pantallas existentes; (2) respetar la frontera del bundle móvil importando solo tipos de `@melodify/contracts` (sin arrastrar Zod ni `apps/api/src/lib/text.ts`) con validadores puros locales para `bio` (`<=300` grafemas o `null`), `avatarUrl` (`http/https <=512` o `null`), `PATCH /users/me` no vacío, opiniones (`0,5..5` y `<=2000`) y comentarios (`<=1000`); (3) completar la transición ante fallo de red en `checking`/`renewing` manteniendo sesión recordada en `offline` y el contrato `SessionController -> AppSession`; (4) resolver navegación en `followed` de `Actividad`, `ProfileEditor`, `ConfirmDeleteDialog`, ruta a perfil ajeno en `AppShell`, `/following` sin cursor (`FollowingList`) y conservación de pasos `0,5` en `ratings.ts`.
