# Diario de etapa — u1-schema-base / functional-design

> Plantilla de observación de la etapa. No editar las invariantes de esta cabecera.

## Interpretations

- `contract-summary.md` C1 enumera los «campos principales» de las entidades, no una lista cerrada. Se añade `idempotencyKey` a `Comment` como campo de soporte exigido por C4 y por FR5.2/FR7.3.
- `components.md` menciona correo en la lista histórica de atributos de `User`, pero ni `requirements.md` ni C1 lo piden; NFR10 favorece la minimización, así que el esquema no lo persiste.
- `workId` se trata como identidad canónica compuesta por tipo e ID externo; el ID externo se conserva sin normalizar.
- U1 no tiene historias propias en `unit-of-work-story-map.md`; la especificación funcional describe las invariantes que habilitan a U3 y U4, no criterios de aceptación inventados.

## Deviations

- No se genera `frontend-components.md` porque el `kind` de U1 es `spec` y no contiene UI.
- La tabla de trazabilidad no puede declarar AC propios para U1: la cobertura se demuestra en las unidades consumidoras, tal como registra el mapa de historias.

## Tradeoffs

- Persistir `idempotencyKey` añade un campo al esquema, pero hace verificable en el servidor la protección contra doble envío que FR5.2 y FR7.3 piden.
- No crear una tabla de actividad evita escrituras y desincronización; la actividad se deriva en lectura con `updatedAt` para las ediciones.
- No persistir correo reduce datos personales y evita un campo sin requisito que lo justifique.

## Open questions

None.

## Review

Pendiente: la revisión de arquitectura se registrará en el fichero de revisión devuelto por el workflow; este diario no es el registro de la revisión.
