# Mapa de historias a unidades — Backend de Melodify

> Cada historia de `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/user-stories/stories.md` con la unidad que implementa sus criterios de aceptación. La topología está en `unit-of-work-dependency.md`; la definición de cada unidad, en `unit-of-work.md`.

## Reparto por historia

| Historia | Unit ID | Directory | Notas |
|---|---|---|---|
| US1.1 — Crear cuenta real | U3 | `u3-api-skeleton` | Registro, `handle` único y Argon2id en el tramo del esqueleto. |
| US1.2 — Acceder y renovar sesión | U3 | `u3-api-skeleton` | JWT y refresh rotatorio del esqueleto. |
| US1.3 — Cerrar sesión | U3 | `u3-api-skeleton` | Revocación del refresh en el esqueleto. |
| US2.1 — Ver y editar perfil público | U4 | `u4-api-social` | Perfil fuera del tramo (Q2-A); se construye sobre cuentas ya probadas. |
| US3.1 — Publicar opinión sobre una obra | U3 | `u3-api-skeleton` | Publicación y lectura del esqueleto. |
| US3.2 — Editar propia opinión | U4 | `u4-api-social` | La edición no forma parte del tramo (Q2-A); completa `OpinionComponent` sobre el esqueleto. |
| US3.3 — Leer opiniones | U3; U5 | `u3-api-skeleton`; `u5-app-adapter` | Lectura en el servidor (U3) y estados vacío/error con «Reintentar» en la app (U5). |
| US4.1 — Dar y quitar me gusta | U4 | `u4-api-social` | `EngagementComponent`. |
| US4.2 — Comentar una opinión | U4 | `u4-api-social` | `EngagementComponent`. |
| US4.3 — Listar comentarios | U4; U5 | `u4-api-social`; `u5-app-adapter` | Listado en el servidor (U4) y estados vacío/error en la app (U5). |
| US5.1 — Ver feed global | U3 | `u3-api-skeleton` | Feed global paginado del esqueleto. |
| US5.2 — Ver actividad pública | U4 | `u4-api-social` | `ActivityComponent` derivado. |
| US6.1 — Seguir y dejar de seguir | U4 | `u4-api-social` | `FollowComponent`. |
| US6.2 — Consentimiento, rectificación y borrado | U3; U4 | `u3-api-skeleton`; `u4-api-social` | Consentimiento en el registro (U3); rectificación y anonimización de la cuenta (U4). |
| US7.1 — Errores comprensibles y acciones seguras | U3; U5 | `u3-api-skeleton`; `u5-app-adapter` | Sobre de error en español en el servidor (U3) y presentación con «Reintentar» en la app (U5). |
| US7.2 — Fallo del servicio y verificación de salud | U3; U5 | `u3-api-skeleton`; `u5-app-adapter` | Ruta de salud (U3) y degradación a respaldo local de solo lectura (U5). |

## Unidades habilitadoras

`u1-schema-base` (U1) y `u2-contracts` (U2) no implementan historias de usuario por sí mismas: son la base de esquema y de contratos sobre la que se apoyan todas las demás. No tienen fila propia porque no son dueñas de ningún criterio de aceptación de negocio; su cobertura se demuestra a través de las unidades que las consumen.

## Orden dentro de cada unidad

- **U3**: US1.1 → US1.2 → US1.3 → US3.1 → US3.3 → US5.1 → US6.2 (consentimiento) → US7.1/US7.2 (ruta de salud). El registro precede al acceso; la publicación precede a la lectura y al feed.
- **U4**: US2.1 → US3.2 → US4.1 → US4.2 → US4.3 → US5.2 → US6.1 → US6.2 (rectificación y borrado). El perfil y las opiniones preceden a las interacciones; la actividad consume opiniones, interacciones y seguimientos.
- **U5**: US3.3 → US4.3 → US7.1 → US7.2. El adaptador se construye sobre las rutas ya expuestas por U3 y U4.

## Verificación de cobertura

Las 16 historias (`US1.1` a `US7.2`) quedan asignadas a al menos una unidad. U3 y U4 concentran la lógica del servicio; U5 implementa los criterios de aceptación de la app (estados, errores y degradación). U1 y U2 quedan documentadas como habilitadoras.
