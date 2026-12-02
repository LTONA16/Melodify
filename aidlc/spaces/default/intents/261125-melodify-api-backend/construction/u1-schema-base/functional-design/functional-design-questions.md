# Preguntas de Diseño Funcional — u1-schema-base

> No hay preguntas abiertas para esta unidad. La unidad es habilitadora, no implementa historias de usuario propias (`unit-of-work-story-map.md`), y las decisiones que le corresponden ya quedaron fijadas en `unit-of-work.md`, `requirements.md`, `components.md`, `decisions.md` y `contract-summary.md`. Abrir una ronda nueva de preguntas repetiría decisiones ya tomadas.

## Decisiones heredadas que se aplican sin reabrir

- `unit-of-work.md`: U1 entrega la base de esquema y su reversión; no implementa criterios de aceptación de negocio.
- `decisions.md` ADR-001: valoración almacenada como entero de décimas.
- `decisions.md` ADR-002: título y artista son caché de presentación escrita una sola vez.
- `decisions.md` ADR-003: actividad derivada del estado actual, sin tabla de eventos.
- `decisions.md` ADR-005: borrado de cuenta como anonimización inmediata.
- `decisions.md` ADR-006: migración nueva con reversión revisada.
- `contract-summary.md` C1: esquema compartido, con los campos principales de las ocho entidades.
- `contract-summary.md` C4: la petición de comentario acepta `idempotencyKey`.

## Supuestos de diseño registrados

- C1 dice «campos principales»; el diseño puede añadir campos de soporte necesarios para cumplir requisitos ya aceptados sin contradecir el contrato.
- No se persiste correo electrónico: ningún requisito lo pide, C1 no lo define y NFR10 exige minimización de datos personales.
- Se persiste `idempotencyKey` en `Comment` para que FR5.2 y FR7.3 sean verificables en el servidor.

## Análisis de respuestas

No hay respuestas nuevas que analizar: no hay ambigüedad, contradicción ni detalle faltante que bloquee la generación de artefactos. Las esquinas que el checklist de producto señala y que afectan a este tramo quedan resueltas como reglas en `rules.md`: límites de valoración y texto, ID externo opaco, handle case-insensitive, doble envío de comentario, idempotencia de me gusta y seguimiento, anonimización y reversión de esquema.
